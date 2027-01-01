'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { RoomOwners } = require('../app/security');

const ADMIN_TOKEN = 'test-admin-token';
const API_KEY_SECRET = 'test-api-secret';
const TURN_CREDENTIAL = 'test-turn-credential';

function freePort() {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });
}

async function startApp(t, env) {
    const port = await freePort();
    const baseURL = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ['app/server.js'], {
        cwd: path.join(__dirname, '..'),
        env: {
            ...process.env,
            HOST: baseURL,
            PORT: String(port),
            MEDIASOUP_NUM_WORKERS: '1',
            ADMIN_ONLY_BROADCAST: 'false',
            ADMIN_TOKEN,
            API_KEY_SECRET,
            TURN_SERVER_ENABLED: 'true',
            TURN_SERVER_URL: 'turn:turn.example.com:443',
            TURN_SERVER_USERNAME: 'user',
            TURN_SERVER_CREDENTIAL: TURN_CREDENTIAL,
            TURN_SERVER_SECRET: '',
            RTMP_ENABLED: 'false',
            NGROK_ENABLED: 'false',
            SENTRY_ENABLED: 'false',
            OIDC_ENABLED: 'false',
            CORS_ORIGIN: '*',
            DEBUG: 'true',
            ...env,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const app = { baseURL, child, output: '' };
    child.stdout.on('data', (chunk) => (app.output += chunk));
    child.stderr.on('data', (chunk) => (app.output += chunk));
    t.after(() => child.kill('SIGKILL'));

    for (let i = 0; i < 100; i++) {
        try {
            await fetch(`${baseURL}/robots.txt`);
            return app;
        } catch {
            if (child.exitCode !== null) break;
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
    }
    throw new Error(`Server did not start:\n${app.output}`);
}

// Minimal raw Socket.IO client, able to send what the real one never would
async function connect(t, { baseURL }) {
    const ws = new WebSocket(`${baseURL.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`);
    t.after(() => ws.close());
    const client = { events: [], acks: new Map(), nextAck: 0 };
    await new Promise((resolve, reject) => {
        ws.onerror = () => reject(new Error('WebSocket error'));
        ws.onmessage = ({ data }) => {
            if (data[0] === '0') ws.send('40');
            else if (data === '2') ws.send('3');
            else if (data.startsWith('40')) {
                client.id = JSON.parse(data.slice(2)).sid;
                resolve();
            } else if (data.startsWith('42')) client.events.push(JSON.parse(data.slice(2)));
            else if (data.startsWith('43')) {
                const [, id, args] = /^43(\d+)(.*)$/s.exec(data);
                client.acks.get(Number(id))(JSON.parse(args)[0]);
            }
        };
    });
    client.emit = (...packet) => ws.send(`42${JSON.stringify(packet)}`);
    client.request = (...packet) =>
        new Promise((resolve) => {
            client.acks.set(client.nextAck, resolve);
            ws.send(`42${client.nextAck++}${JSON.stringify(packet)}`);
        });
    // The server handles packets in order, so this one is answered once the previous ones are done
    client.sync = () => client.request('authorizeBroadcaster', `sync-${client.id}`, ADMIN_TOKEN, 'sync');
    client.received = (event) => client.events.filter(([name]) => name === event).map(([, ...args]) => args);
    client.close = () => new Promise((resolve) => ((ws.onclose = resolve), ws.close()));
    return client;
}

async function syncAll(...clients) {
    for (const client of clients) await client.sync();
    for (const client of clients) await client.sync();
}

test('P2P: signaling is only relayed between a viewer and its own broadcaster', async (t) => {
    const app = await startApp(t, { BROADCASTING: 'p2p' });
    const [host, viewer, attacker] = await Promise.all([connect(t, app), connect(t, app), connect(t, app)]);

    host.emit('broadcaster', 'room1', '', 'host-key');
    await host.sync();
    viewer.emit('viewer', 'room1', 'Alice');
    await syncAll(viewer, host);
    assert.equal(host.received('viewer')[0][0], viewer.id);

    attacker.emit('broadcaster', 'room2', '', 'attacker-key');
    for (const target of [[], [viewer.id], viewer.id, host.id, null, {}]) {
        for (const event of ['offer', 'answer', 'candidate']) attacker.emit(event, target, 'evil');
    }
    attacker.emit('disconnectViewer', 'room1', viewer.id);

    host.emit('offer', viewer.id, 'sdp-offer');
    viewer.emit('answer', host.id, 'sdp-answer');
    viewer.emit('candidate', host.id, 'viewer-candidate');
    host.emit('candidate', viewer.id, 'host-candidate');
    await syncAll(attacker, host, viewer);

    assert.deepEqual(
        viewer.received('offer').map(([from, sdp]) => [from, sdp]),
        [[host.id, 'sdp-offer']]
    );
    assert.deepEqual(viewer.received('candidate'), [[host.id, 'host-candidate']]);
    assert.deepEqual(host.received('answer'), [[viewer.id, 'sdp-answer']]);
    assert.deepEqual(host.received('candidate'), [[viewer.id, 'viewer-candidate']]);
    assert.deepEqual(viewer.received('viewerDisconnect'), []);
});

for (const mode of ['p2p', 'sfu']) {
    test(`${mode}: a live room can only be reclaimed with the key of its broadcaster`, async (t) => {
        const app = await startApp(t, { BROADCASTING: mode });
        const [host, attacker, refreshed] = await Promise.all([connect(t, app), connect(t, app), connect(t, app)]);

        host.emit('broadcaster', 'room1', '', 'host-key');
        await host.sync();

        for (const key of ['', 'wrong-key', null, {}]) attacker.emit('broadcaster', 'room1', '', key);
        await attacker.sync();
        assert.equal(attacker.received('broadcasterRejected').length, 4);

        // Still reserved right after the broadcaster leaves, e.g. during a page refresh
        await host.close();
        assert.match((await attacker.request('authorizeBroadcaster', 'room1', '', 'wrong-key')).error, /already/);
        assert.deepEqual(await refreshed.request('authorizeBroadcaster', 'room1', '', 'host-key'), {
            authorized: true,
        });
    });

    test(`${mode}: malformed packets do not stop the server`, async (t) => {
        const app = await startApp(t, { BROADCASTING: mode });
        const client = await connect(t, app);
        const badKey = { toString: 1, valueOf: 1 };
        const events = [
            'broadcaster',
            'viewer',
            'authorizeBroadcaster',
            'disconnectViewer',
            ...(mode === 'p2p'
                ? ['offer', 'answer', 'candidate']
                : ['sfu-dataMessage', 'sfu-consume', 'sfu-produce', 'sfu-getRtpCapabilities', 'sfu-pauseProducer']),
        ];
        for (const event of events) {
            for (const args of [[], [null], [badKey, badKey], [{ broadcastID: 'x' }], [{ broadcastID: badKey }], [1]]) {
                client.emit(event, ...args);
            }
        }
        client.emit('viewer', '__proto__', 'Alice');
        client.emit('sfu-dataMessage', { broadcastID: '__proto__', method: 'message', action: { message: 'hi' } });
        await client.sync();

        assert.equal(app.child.exitCode, null, app.output);
        assert.equal((await fetch(`${app.baseURL}/robots.txt`)).status, 200);
    });
}

test('P2P: with a TURN secret both peers get temporary credentials, never the fixed ones', async (t) => {
    const secret = 'test-turn-secret';
    const app = await startApp(t, { BROADCASTING: 'p2p', TURN_SERVER_SECRET: secret });
    const [host, viewer] = await Promise.all([connect(t, app), connect(t, app)]);

    host.emit('broadcaster', 'room1', '', 'host-key');
    await host.sync();
    viewer.emit('viewer', 'room1', 'Alice');
    await syncAll(viewer, host);
    host.emit('offer', viewer.id, 'sdp-offer');
    await syncAll(host, viewer);

    for (const iceServers of [host.received('viewer')[0][1], viewer.received('offer')[0][2]]) {
        const { username, credential } = iceServers.find(({ urls }) => urls.startsWith('turn:'));
        assert.ok(Number(username) > Date.now() / 1000);
        assert.equal(credential, crypto.createHmac('sha1', secret).update(username).digest('base64'));
    }
    assert.ok(!app.output.includes(secret), 'the TURN secret was logged');
});

test('secrets are not logged, and the admin token is still enforced', async (t) => {
    const app = await startApp(t, { BROADCASTING: 'p2p', ADMIN_ONLY_BROADCAST: 'true' });
    const page = (query) => fetch(`${app.baseURL}/broadcast?id=room1&name=alice${query}`, { redirect: 'manual' });
    assert.equal((await page(`&token=${ADMIN_TOKEN}`)).status, 200);
    assert.equal((await page('&token=wrong')).status, 302);
    assert.equal((await page('')).status, 200);
    await fetch(`${app.baseURL}/api/v1/join`, {
        method: 'POST',
        headers: { authorization: API_KEY_SECRET, 'Content-Type': 'application/json' },
        body: '{"room":"room1"}',
    });

    const client = await connect(t, app);
    assert.match((await client.request('authorizeBroadcaster', 'room1', '', 'key')).error, /admin token/);
    assert.deepEqual(await client.request('authorizeBroadcaster', 'room1', ADMIN_TOKEN, 'key'), { authorized: true });

    assert.match(app.output, /Server is running/);
    assert.match(app.output, /token=\[REDACTED\]/);
    for (const secret of [ADMIN_TOKEN, API_KEY_SECRET, TURN_CREDENTIAL]) {
        assert.ok(!app.output.includes(secret), `${secret} was logged`);
    }
});

test('the REST API is refused with a missing or publicly known API key', async (t) => {
    const join = async ({ baseURL }, authorization) => {
        const headers = { authorization, 'Content-Type': 'application/json' };
        const res = await fetch(`${baseURL}/api/v1/join`, { method: 'POST', headers, body: '{"room":"room1"}' });
        return { status: res.status, body: await res.json() };
    };
    const published = 'mirotalkbro_default_secret';
    for (const API_KEY_SECRET of [published, '']) {
        const app = await startApp(t, { BROADCASTING: 'p2p', API_KEY_SECRET });
        const { status, body } = await join(app, published);
        assert.equal(status, 403);
        assert.match(body.error, /Set your own API_KEY_SECRET/);
        assert.match(app.output, /WARNING: API_KEY_SECRET/);
    }
    const app = await startApp(t, { BROADCASTING: 'p2p' });
    assert.equal((await join(app, API_KEY_SECRET)).status, 200);
    assert.equal((await join(app, published)).status, 403);
});

test('a room is free again once its broadcaster has been gone for the grace period', async () => {
    const owners = new RoomOwners(20);
    assert.equal(owners.claim('room1', 'host', 'host-key'), true);
    owners.release('host');
    assert.equal(owners.claim('room1', 'host-refreshed', 'host-key'), true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(owners.claim('room1', 'other', 'other-key'), false);

    owners.release('host-refreshed');
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(owners.claim('room1', 'other', 'other-key'), true);
});

test('P2P: viewers are told that the broadcaster left, but not when the server is shutting down', async (t) => {
    const app = await startApp(t, { BROADCASTING: 'p2p' });
    // Sockets are closed in connection order: the viewer is still connected when its broadcaster goes
    const join = async () => {
        const [host, viewer] = [await connect(t, app), await connect(t, app)];
        host.emit('broadcaster', 'room', '', 'key');
        await host.sync();
        viewer.emit('viewer', 'room', 'Bob');
        await viewer.sync();
        return { host, viewer };
    };

    const left = await join();
    await left.host.close();
    await syncAll(left.viewer);
    assert.equal(left.viewer.received('broadcasterDisconnect').length, 1);
    await left.viewer.close();

    const { viewer } = await join();
    const exited = new Promise((resolve) => app.child.on('exit', resolve));
    app.child.kill('SIGTERM');
    await exited;
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(viewer.received('broadcasterDisconnect').length, 0);
});
