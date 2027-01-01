'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const CLIENT_ID = 'test-client';
const HANDSHAKE_PATH = '/socket.io/?EIO=4&transport=polling';

function freePort() {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });
}

// Minimal OIDC provider: approves every login and signs a valid ID token
async function startIdp(t) {
    const issuer = `http://127.0.0.1:${await freePort()}`;
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    let nonce;

    const signIdToken = () => {
        const now = Math.floor(Date.now() / 1000);
        const claims = { iss: issuer, sub: 'alice', aud: CLIENT_ID, iat: now, exp: now + 3600, nonce };
        const payload = `${base64url({ alg: 'RS256', kid: 'test' })}.${base64url(claims)}`;
        return `${payload}.${crypto.sign('sha256', Buffer.from(payload), privateKey).toString('base64url')}`;
    };

    const server = http.createServer((req, res) => {
        const url = new URL(req.url, issuer);
        const json = (body) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(body));
        };
        switch (url.pathname) {
            case '/authorize': {
                nonce = url.searchParams.get('nonce');
                const callback = new URL(url.searchParams.get('redirect_uri'));
                callback.searchParams.set('code', 'test-code');
                callback.searchParams.set('state', url.searchParams.get('state'));
                res.writeHead(302, { Location: callback.href });
                return res.end();
            }
            case '/token':
                return json({ access_token: 'test', token_type: 'Bearer', expires_in: 3600, id_token: signIdToken() });
            case '/jwks':
                return json({
                    keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }],
                });
            default:
                return json({
                    issuer,
                    authorization_endpoint: `${issuer}/authorize`,
                    token_endpoint: `${issuer}/token`,
                    jwks_uri: `${issuer}/jwks`,
                    response_types_supported: ['code'],
                    subject_types_supported: ['public'],
                    id_token_signing_alg_values_supported: ['RS256'],
                });
        }
    });
    await new Promise((resolve) => server.listen(new URL(issuer).port, '127.0.0.1', resolve));
    t.after(() => {
        server.closeAllConnections();
        server.close();
    });
    return issuer;
}

async function startApp(t, env) {
    const issuer = await startIdp(t);
    const port = await freePort();
    const baseURL = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ['app/server.js'], {
        cwd: path.join(__dirname, '..'),
        env: {
            ...process.env,
            HOST: baseURL,
            PORT: String(port),
            BROADCASTING: 'p2p',
            ADMIN_ONLY_BROADCAST: 'false',
            RTMP_ENABLED: 'false',
            NGROK_ENABLED: 'false',
            SENTRY_ENABLED: 'false',
            TRUST_PROXY: 'false',
            CORS_ORIGIN: '*',
            OIDC_ENABLED: 'true',
            OIDC_AUTH_REQUIRED: 'false',
            OIDC_BASE_URL_DYNAMIC: 'false',
            OIDC_ALLOWED_DYNAMIC_BASE_URLS: '',
            OIDC_ISSUER_BASE_URL: issuer,
            OIDC_BASE_URL: baseURL,
            OIDC_CLIENT_ID: CLIENT_ID,
            OIDC_CLIENT_SECRET: 'test-secret',
            OIDC_ID_TOKEN_SIGNING_ALG: 'RS256',
            SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
            ...(typeof env === 'function' ? env(baseURL) : env),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    t.after(() => child.kill('SIGKILL'));

    for (let i = 0; i < 100; i++) {
        try {
            await fetch(`${baseURL}/robots.txt`);
            return baseURL;
        } catch {
            if (child.exitCode !== null) break;
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
    }
    throw new Error(`Server did not start:\n${output}`);
}

// Follows the full authorization code flow and returns the session cookie
async function login(baseURL) {
    const cookies = new Map();
    let url = `${baseURL}/broadcast?id=room1&name=alice`;
    for (let i = 0; i < 6; i++) {
        const cookie = [...cookies].map((pair) => pair.join('=')).join('; ');
        const res = await fetch(url, { redirect: 'manual', headers: { cookie } });
        for (const header of res.headers.getSetCookie()) {
            const [name, ...value] = header.split(';')[0].split('=');
            cookies.set(name, value.join('='));
        }
        if (res.status === 200) return `appSession=${cookies.get('appSession')}`;
        assert.equal(res.status, 302, await res.text());
        url = new URL(res.headers.get('location'), url).href;
    }
    throw new Error('Login did not complete');
}

const handshake = (baseURL, cookie = '') => fetch(baseURL + HANDSHAKE_PATH, { headers: { cookie } });

function websocketHandshakeStatus(baseURL, cookie = '') {
    return new Promise((resolve, reject) => {
        const req = http.get(`${baseURL}/socket.io/?EIO=4&transport=websocket`, {
            headers: {
                Connection: 'Upgrade',
                Upgrade: 'websocket',
                'Sec-WebSocket-Version': '13',
                'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
                Cookie: cookie,
            },
        });
        req.on('error', reject);
        req.on('response', (res) => {
            res.resume();
            resolve(res.statusCode);
        });
        req.on('upgrade', (res, socket) => {
            socket.destroy();
            resolve(res.statusCode);
        });
    });
}

// Registers as broadcaster over the polling transport and returns every packet received until `until` matches
async function registerBroadcaster(baseURL, cookie, until) {
    const { sid } = JSON.parse((await (await handshake(baseURL, cookie)).text()).slice(1));
    const url = `${baseURL}${HANDSHAKE_PATH}&sid=${sid}`;
    const post = (body) => fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' } });
    await post('40');
    await post('420["broadcaster","room1",null]');
    let received = '';
    while (!until.test(received)) {
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        received += await res.text();
    }
    return received;
}

test('OIDC_AUTH_REQUIRED=true rejects unauthenticated Socket.IO handshakes', async (t) => {
    const baseURL = await startApp(t, { OIDC_AUTH_REQUIRED: 'true' });

    assert.equal((await handshake(baseURL)).status, 403);
    assert.equal((await handshake(baseURL, 'appSession=forged')).status, 403);
    assert.equal(await websocketHandshakeStatus(baseURL), 400);

    const cookie = await login(baseURL);
    assert.equal((await handshake(baseURL, cookie)).status, 200);
    assert.equal(await websocketHandshakeStatus(baseURL, cookie), 101);
});

// Anyone can run an app with the secret that was published in .env.template, and log in there
test('a session made with the published SESSION_SECRET is refused', async (t) => {
    const env = { OIDC_AUTH_REQUIRED: 'true', SESSION_SECRET: 'mirotalk-bro-oidc-secret' };
    const [baseURL, attackerURL] = [await startApp(t, env), await startApp(t, env)];

    const forged = await login(attackerURL);
    assert.equal((await handshake(baseURL, forged)).status, 403);
    const page = await fetch(`${baseURL}/broadcast?id=room1&name=a`, {
        redirect: 'manual',
        headers: { cookie: forged },
    });
    assert.equal(page.status, 302);

    assert.equal((await handshake(baseURL, await login(baseURL))).status, 200);
});

test('sessions are accepted when the OIDC base URL is dynamic', async (t) => {
    const baseURL = await startApp(t, (url) => ({
        OIDC_AUTH_REQUIRED: 'true',
        OIDC_BASE_URL_DYNAMIC: 'true',
        OIDC_BASE_URL: '',
        OIDC_ALLOWED_DYNAMIC_BASE_URLS: url,
    }));

    assert.equal((await handshake(baseURL)).status, 403);
    assert.equal((await handshake(baseURL, await login(baseURL))).status, 200);
});

test('OIDC_AUTH_REQUIRED=false keeps viewers public but broadcasting requires login (p2p)', async (t) => {
    const baseURL = await startApp(t, {});
    const roomSource = async () => (await (await fetch(`${baseURL}/api/v1/room/room1/source`)).json()).sourceType;

    await registerBroadcaster(baseURL, '', /broadcasterRejected/);
    assert.equal(await roomSource(), 'none');

    await registerBroadcaster(baseURL, await login(baseURL), /broadcastingMode/);
    assert.equal(await roomSource(), 'browser');
});

test('OIDC_AUTH_REQUIRED=false keeps viewers public but broadcasting requires login (sfu)', async (t) => {
    const baseURL = await startApp(t, { BROADCASTING: 'sfu', MEDIASOUP_NUM_WORKERS: '1' });

    assert.match(await registerBroadcaster(baseURL, '', /430\[/), /login required/);
    assert.match(await registerBroadcaster(baseURL, await login(baseURL), /430\[/), /"registered":true/);
});
