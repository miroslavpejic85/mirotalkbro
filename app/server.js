'use strict';

/**
 * MiroTalk BRO - Server component
 *
 * @link    GitHub: https://github.com/miroslavpejic85/mirotalkbro
 * @link    Live demo: https://bro.mirotalk.com
 * @license Open source: AGPLv3 | Commercial/closed source (official channel): https://docs.mirotalk.com/sites/bro/
 * @author  Miroslav Pejic - miroslav.pejic.85@gmail.com
 * @version 1.5.34
 */

require('dotenv').config();

const crypto = require('crypto');
const httpolyglot = require('httpolyglot');
const { auth, requiresAuth } = require('express-openid-connect');
const compression = require('compression');
const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const app = express();
const path = require('path');
const fs = require('fs');

const ServerApi = require('./api');
const yaml = require('js-yaml');
const swaggerUi = require('swagger-ui-express');
const swaggerDocument = yaml.load(fs.readFileSync(path.join(__dirname, '/api/swagger.yaml'), 'utf8'));

const { applyEmbedHeaders, embedAllowedOrigins, embedCsp } = require('./middleware/embedHeaders');
const { createOidcSessionCheck } = require('./middleware/oidcSocketAuth');
const {
    isSafeSessionSecret,
    getSessionSecret,
    isValidToken,
    onSafe,
    sanitizeUsername,
    redactUrl,
    redactHeaders,
    RoomOwners,
} = require('./security');

const packageJson = require('../package.json');

const logs = require('./logs');
const { getIceServers } = require('./iceServers');
const { applySantaHatSection } = require('./santaHat');
const { keepPeerId, isConnectionLost } = require('./peerSession');
const log = new logs('server');

// No prototype: the keys can come from clients (e.g. '__proto__')
const broadcasters = Object.create(null); // collect broadcasters grouped by socket.id
const viewers = Object.create(null); // collect viewers grouped by socket.id
const roomOwners = new RoomOwners();

// Broadcasting mode: 'p2p' (mesh) or 'sfu' (mediasoup)
const broadcastingMode = (process.env.BROADCASTING || 'p2p').toLowerCase();
const isSFU = broadcastingMode === 'sfu';
const rtmpEnabled = getEnvBoolean(process.env.RTMP_ENABLED);
const rtmpPublishToken = process.env.RTMP_PUBLISH_TOKEN || '';
const rtmpInternalToken = crypto.randomBytes(32).toString('hex');

// mediasoup SFU handler (loaded only when needed)
const sfuHandler = isSFU ? require('./mediasoup-handler') : null;

// Query params example
const broadcast = 'broadcast?id=123&name=Broadcaster';
const viewer = 'viewer?id=123&name=Viewer';
const viewerHome = 'home?id=123';

// Sentry config
const Sentry = require('@sentry/node');
const sentryEnabled = getEnvBoolean(process.env.SENTRY_ENABLED);
const sentryLogLevels = process.env.SENTRY_LOG_LEVELS
    ? process.env.SENTRY_LOG_LEVELS.split(',').map((level) => level.trim())
    : ['error'];
const sentryDSN = process.env.SENTRY_DSN;
const sentryTracesSampleRate = parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE);
// Setup sentry client
if (sentryEnabled && typeof sentryDSN === 'string' && sentryDSN.trim()) {
    log.info('Sentry monitoring started...');

    Sentry.init({
        dsn: sentryDSN,
        tracesSampleRate: sentryTracesSampleRate,
    });

    const stripAnsi = (str) => str.replace(/\u001b\[[0-9;]*m/g, '');

    const originalConsole = {};
    sentryLogLevels.forEach((level) => {
        originalConsole[level] = console[level];
        console[level] = function (...args) {
            const cleanMsg = stripAnsi(args.map(String).join(' '));
            switch (level) {
                case 'warn':
                    Sentry.captureMessage(cleanMsg, 'warning');
                    break;
                case 'error':
                    args[0] instanceof Error
                        ? Sentry.captureException(args[0])
                        : Sentry.captureException(new Error(cleanMsg));
                    break;
            }
            originalConsole[level].apply(console, args);
        };
    });

    // log.error('Sentry error', { foo: 'bar' });
    // log.warn('Sentry warning');
}

// Server
const port = process.env.PORT || 3016;
const host = process.env.HOST || `http://localhost:${port}`;

// Admin-only broadcasting restriction
const adminOnlyBroadcast = getEnvBoolean(process.env.ADMIN_ONLY_BROADCAST);
const adminToken = process.env.ADMIN_TOKEN || 'mirotalkbro_default_admin_token';

// API
const apiKeySecret = process.env.API_KEY_SECRET;
const apiBasePath = '/api/v1'; // api endpoint path
const rtmpAuthPath = `${apiBasePath}/rtmp/auth`; // MediaMTX authentication callback
const apiDocs = host + apiBasePath + '/docs'; // api docs

// Ngrok
const ngrok = require('@ngrok/ngrok');
const { env } = require('process');
const ngrokEnabled = getEnvBoolean(process.env.NGROK_ENABLED);
const ngrokAuthToken = process.env.NGROK_AUTH_TOKEN;

// Define paths to the SSL key and certificate files
const keyPath = path.join(__dirname, 'ssl/key.pem');
const certPath = path.join(__dirname, 'ssl/cert.pem');

// Read SSL key and certificate files securely
const options = {
    key: fs.readFileSync(keyPath, 'utf-8'),
    cert: fs.readFileSync(certPath, 'utf-8'),
};

// Server both http and https
const server = httpolyglot.createServer(options, app);

// Trust Proxy
const trustProxy = !!getEnvBoolean(process.env.TRUST_PROXY);

// Cors
const cors_origin = process.env.CORS_ORIGIN;
const cors_methods = process.env.CORS_METHODS;

let corsOrigin = '*';
let corsMethods = ['GET', 'POST'];

if (cors_origin && cors_origin !== '*') {
    try {
        corsOrigin = JSON.parse(cors_origin);
    } catch (error) {
        log.error('Error parsing CORS_ORIGIN', error.message);
    }
}

if (cors_methods && cors_methods !== '') {
    try {
        corsMethods = JSON.parse(cors_methods);
    } catch (error) {
        log.error('Error parsing CORS_METHODS', error.message);
    }
}

const corsOptions = {
    origin: corsOrigin,
    methods: corsMethods,
};

const OIDC = {
    enabled: process.env.OIDC_ENABLED ? getEnvBoolean(process.env.OIDC_ENABLED) : false,
    baseUrlDynamic: process.env.OIDC_BASE_URL_DYNAMIC ? getEnvBoolean(process.env.OIDC_BASE_URL_DYNAMIC) : false,
    /*
     * When `baseUrlDynamic` is true, the OIDC baseURL (and therefore the redirect_uri
     * sent to the IdP) is derived from the incoming `Host` header. To prevent
     * Host-header injection from redirecting authorization codes to an attacker,
     * list every origin the server is allowed to serve here (full origin, no path).
     * The static `config.baseURL` is always trusted and does not need to be repeated.
     *
     * Example: OIDC_ALLOWED_DYNAMIC_BASE_URLS='https://bro.example.com,https://bro.eu.example.com'
     */
    allowedDynamicBaseURLs: process.env.OIDC_ALLOWED_DYNAMIC_BASE_URLS
        ? process.env.OIDC_ALLOWED_DYNAMIC_BASE_URLS.split(',')
              .map((u) => u.trim())
              .filter(Boolean)
        : [],
    config: {
        issuerBaseURL: process.env.OIDC_ISSUER_BASE_URL,
        clientID: process.env.OIDC_CLIENT_ID,
        clientSecret: process.env.OIDC_CLIENT_SECRET,
        idTokenSigningAlg: (process.env.OIDC_ID_TOKEN_SIGNING_ALG || '').trim() || 'RS256',
        baseURL: process.env.OIDC_BASE_URL,
        secret: getSessionSecret(process.env.SESSION_SECRET),
        authorizationParams: {
            response_type: 'code',
            scope: 'openid profile email',
        },
        authRequired: process.env.OIDC_AUTH_REQUIRED ? getEnvBoolean(process.env.OIDC_AUTH_REQUIRED) : false,
        auth0Logout: process.env.OIDC_AUTH_LOGOUT ? getEnvBoolean(process.env.OIDC_AUTH_LOGOUT) : true, // Set to true to enable logout with Auth0
        routes: {
            callback: '/auth/callback',
            login: false,
            logout: '/logout',
        },
    },
};

if (OIDC.enabled && !isSafeSessionSecret(process.env.SESSION_SECRET)) {
    log.warn(
        'SESSION_SECRET is missing or publicly known: using a random one, users must log in again after a restart'
    );
}

const OIDCAuth = function (req, res, next) {
    if (OIDC.enabled) {
        if (req.oidc.isAuthenticated()) {
            log.debug('OIDC ------> User already Authenticated');
            return next();
        }
        requiresAuth()(req, res, next);
    } else {
        next();
    }
};

// Socket.IO bypasses the Express middleware, so the OIDC session is checked on its handshake
const hasOidcSession = OIDC.enabled ? createOidcSessionCheck(OIDC.config) : null;

const io = require('socket.io')(server, {
    cors: corsOptions,
    allowRequest: async (req, callback) => {
        if (!OIDC.enabled) return callback(null, true);
        req.oidcAuthenticated = await hasOidcSession(req);
        callback(null, req.oidcAuthenticated || !OIDC.config.authRequired);
    },
});

// public html files
const html = {
    public: path.join(__dirname, '../', 'public'),
    home: path.join(__dirname, '../', 'public/views/home.html'),
    broadcast: path.join(__dirname, '../', 'public/views/broadcast.html'),
    viewer: path.join(__dirname, '../', 'public/views/viewer.html'),
    disconnect: path.join(__dirname, '../', 'public/views/disconnect.html'),
    config: path.join(__dirname, '../', 'public/js/config.js'),
    configTemplate: path.join(__dirname, '../', 'public/js/config.template.js'),
};

const isFile = (filePath) => {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
};

// Serve home.html with the {{APP_VERSION}} placeholder replaced and SHOW_SANTA_HAT applied (cached after first read)
const appVersion = `v${packageJson.version}`;
// SHOW_SNOW is the legacy name of this toggle (the snow effect was replaced by the hat)
const santaHatEnabled = getEnvBoolean(process.env.SHOW_SANTA_HAT ?? process.env.SHOW_SNOW, true);
let homeHtmlCache = null;
const sendHome = (res) => {
    if (!homeHtmlCache) {
        homeHtmlCache = applySantaHatSection(
            fs.readFileSync(html.home, 'utf8').replace(/{{APP_VERSION}}/g, appVersion),
            santaHatEnabled
        );
    }
    return res.type('html').send(homeHtmlCache);
};

app.set('trust proxy', trustProxy); // Enables trust for proxy headers (e.g., X-Forwarded-For) based on the trustProxy setting
app.use(helmet.noSniff()); // Enable content type sniffing prevention
app.use(applyEmbedHeaders); // Apply iframe embedding restrictions (CSP frame-ancestors / X-Frame-Options)
app.use(cors(corsOptions));
app.use(compression());
app.use(express.json()); // Api parse body data as json
// Serve the user-customized public/js/config.js, falling back to config.template.js when it is missing
app.get('/js/config.js', (req, res) => {
    res.sendFile(isFile(html.config) ? html.config : html.configTemplate);
});
app.use(express.static(html.public));
app.use(apiBasePath + '/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument)); // api docs

// Logs requests
app.use((req, res, next) => {
    const body =
        req.path === rtmpAuthPath
            ? { ...req.body, token: '[REDACTED]', password: '[REDACTED]', query: '[REDACTED]' }
            : req.body;
    log.debug('New request:', {
        body,
        method: req.method,
        path: redactUrl(req.originalUrl),
    });
    next();
});

app.use((err, req, res, next) => {
    if (err instanceof SyntaxError || err.status === 400 || 'body' in err) {
        log.error('Request Error', {
            header: redactHeaders(req.headers),
            body: req.body,
            error: err.message,
        });
        return res.status(400).send({ status: 404, message: err.message }); // Bad request
    }
    if (req.path.substr(-1) === '/' && req.path.length > 1) {
        let query = req.url.slice(req.path.length);
        res.redirect(301, req.path.slice(0, -1) + query);
    } else {
        log.debug('New request', {
            // headers: req.headers,
            // body: req.body,
            method: req.method,
            path: redactUrl(req.originalUrl),
        });
        next();
    }
});

// OpenID Connect - Dynamically set baseURL based on incoming host and protocol
if (OIDC.enabled) {
    if (OIDC.baseUrlDynamic) {
        // Build an allowlist of origins permitted to be used as the OIDC baseURL.
        // This prevents Host-header injection from rewriting the redirect_uri
        // (see: https://portswigger.net/web-security/host-header).
        // Sources, in order of precedence:
        //   1. OIDC.allowedDynamicBaseURLs (string[] of full origins from OIDC_ALLOWED_DYNAMIC_BASE_URLS)
        //   2. OIDC.config.baseURL (always trusted)
        const configuredAllowlist = Array.isArray(OIDC.allowedDynamicBaseURLs) ? OIDC.allowedDynamicBaseURLs : [];
        const allowedOrigins = new Set(
            [OIDC.config?.baseURL, ...configuredAllowlist]
                .filter(Boolean)
                .map((u) => {
                    try {
                        return new URL(u).origin;
                    } catch {
                        return null;
                    }
                })
                .filter(Boolean)
        );

        // Cache auth middleware per host+protocol to avoid re-creating on every request
        const authMiddlewareCache = new Map();

        app.use((req, res, next) => {
            const host = req.headers.host;
            const protocol = req.protocol === 'https' ? 'https' : 'http';
            const cacheKey = `${protocol}://${host}`;

            // Reject Host headers that are not in the configured allowlist.
            // Without this, an attacker can force the OIDC library to emit a
            // redirect_uri pointing to an attacker-controlled domain.
            if (!allowedOrigins.has(cacheKey)) {
                log.warn('OIDC Host header not in allowlist - rejecting request', {
                    host,
                    origin: cacheKey,
                    allowed: [...allowedOrigins],
                });
                return res.status(400).send('Bad Request: invalid Host header');
            }

            let middleware = authMiddlewareCache.get(cacheKey);
            if (!middleware) {
                const config = { ...OIDC.config, baseURL: cacheKey };
                log.debug('OIDC baseURL (dynamic, new)', config.baseURL);
                try {
                    middleware = auth(config);
                } catch (err) {
                    log.error('OIDC Auth Middleware Error', err);
                    process.exit(1);
                }
                authMiddlewareCache.set(cacheKey, middleware);
            }
            middleware(req, res, next);
        });
    } else {
        // Static baseURL: create middleware once
        log.debug('OIDC baseURL (static)', OIDC.config.baseURL);
        app.use(auth(OIDC.config));
    }
}

app.get('/profile', OIDCAuth, (req, res) => {
    if (OIDC.enabled) {
        log.debug('OIDC User profile requested', req.oidc.user);
        return res.json(req.oidc.user); // Send user information as JSON
    }
    return res.json({ profile: false });
});

app.get('/auth/callback', (req, res, next) => {
    next(); // Let express-openid-connect handle this route
});

app.get('/logout', (req, res) => {
    if (OIDC.enabled) req.logout();
    res.redirect('/'); // Redirect to the home page after logout
});

app.get('/', OIDCAuth, (req, res) => {
    return sendHome(res);
});

app.get('/home', (req, res) => {
    //http://localhost:3016/home?id=123
    const { id } = req.query;
    return Object.keys(req.query).length > 0 && id ? sendHome(res) : notFound(res);
});

app.get('/broadcast', OIDCAuth, (req, res) => {
    //http://localhost:3016/broadcast?id=123&name=broadcaster
    const { id, name, token } = req.query;
    if (!id || !name) return notFound(res);
    // Without a token in the URL, the page sends the one kept in its session storage over the socket
    if (adminOnlyBroadcast && token !== undefined && !isValidAdminToken(token)) {
        return res.redirect(`/viewer?id=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}`);
    }
    return res.sendFile(html.broadcast);
});

app.get('/viewer', (req, res) => {
    //http://localhost:3016/viewer?id=123&name=viewer
    const { id, name } = req.query;
    return Object.keys(req.query).length > 0 && id && name ? res.sendFile(html.viewer) : notFound(res);
});

app.get('/disconnect', (req, res) => {
    return res.sendFile(html.disconnect);
});

// API request join room endpoint
app.post(`${apiBasePath}/join`, (req, res) => {
    const { host, authorization } = req.headers;
    const api = new ServerApi(host, authorization, apiKeySecret);
    if (!api.isAuthorized()) {
        log.debug('MiroTalk get join - Unauthorized', {
            header: redactHeaders(req.headers),
            body: req.body,
        });
        return res.status(403).json({ error: api.getUnauthorizedError() });
    }
    const joinURL = api.getJoinURL(req.body);
    res.json({ join: joinURL });
    log.debug('MiroTalk get join - Authorized', {
        header: redactHeaders(req.headers),
        body: req.body,
        join: joinURL,
    });
});

// MediaMTX HTTP authentication callback. A successful RTMP publish starts the
// FFmpeg-to-mediasoup bridge; RTMP reads are reserved for that bridge process.
app.post(rtmpAuthPath, (req, res) => {
    if (!isSFU || !rtmpEnabled || req.body.protocol !== 'rtmp') return res.sendStatus(403);

    const { action, path: pathName, token } = req.body;
    if (action === 'read') {
        return isValidToken(token, rtmpInternalToken) ? res.sendStatus(204) : res.sendStatus(403);
    }

    if (action !== 'publish' || !isValidToken(token, rtmpPublishToken)) return res.sendStatus(403);

    let broadcastID;
    try {
        broadcastID = sfuHandler.reserveRtmpIngest(pathName);
    } catch (error) {
        log.warn('RTMP publish rejected', { pathName, error: error.message });
        return res.sendStatus(409);
    }

    res.sendStatus(204);
    setImmediate(() => {
        sfuHandler
            .startRtmpIngest(pathName, rtmpInternalToken, io, broadcasters, viewers)
            .catch((error) => log.error('Unable to start RTMP ingest', { broadcastID, error: error.message }));
    });
});

// Expose broadcasting mode and admin flag to clients
app.get('/api/v1/config', (req, res) => {
    res.json({ broadcastingMode, adminOnlyBroadcast, rtmpEnabled: isSFU && rtmpEnabled });
});

// Lets the home page label a room before the client opens a socket
app.get('/api/v1/room/:id/source', (req, res) => {
    const broadcastID = req.params.id;
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(broadcastID)) return res.json({ sourceType: 'none' });
    const sourceType = isSFU
        ? sfuHandler.getRoomSourceType(broadcastID)
        : broadcasters[broadcastID]
          ? 'browser'
          : 'none';
    res.json({ sourceType });
});

app.use((req, res) => {
    return notFound(res);
});

function notFound(res) {
    res.json({ data: '404 not found' });
}

// Socket.io
io.sockets.on('error', (e) => log.error(e));
// P2P: the peers recognize who reconnects by its id, and keep the media that never stopped flowing
if (!isSFU) io.use(keepPeerId(io));
io.sockets.on('connection', (socket) => {
    // Inform client of the broadcasting mode on connect
    socket.emit('broadcastingMode', broadcastingMode);

    if (isSFU) {
        // SFU mode: mediasoup handles media routing
        sfuHandler.handleSfuConnection(socket, io, broadcasters, viewers);

        // SFU still needs broadcaster/viewer registration for room management
        onSafe(socket, 'broadcaster', async ([broadcastID, token, key], respond) => {
            if (!sfuHandler.isValidBroadcastID(broadcastID)) {
                respond({ error: 'Invalid broadcast ID' });
                return;
            }
            if (!authorizeBroadcaster(socket, broadcastID, token, key, respond)) return;
            if (sfuHandler.isRtmpSourceActive(broadcastID)) {
                try {
                    if (!socket.data.sfuBroadcasterIds) socket.data.sfuBroadcasterIds = new Set();
                    socket.data.sfuBroadcasterIds.add(broadcastID);
                    await sfuHandler.attachRtmpModerator(broadcastID, socket);
                    handleBroadcaster(socket, broadcastID);
                    respond({ registered: true, sourceType: 'rtmp', mediaAllowed: false });
                } catch (error) {
                    socket.data.sfuBroadcasterIds?.delete(broadcastID);
                    respond({ error: error.message });
                }
                return;
            }
            if (!socket.data.sfuBroadcasterIds) socket.data.sfuBroadcasterIds = new Set();
            if (socket.data.sfuBroadcasterIds.has(broadcastID) && broadcasters[broadcastID] === socket.id) {
                respond({ registered: true, sourceType: 'browser', mediaAllowed: true });
                return;
            }
            socket.data.sfuBroadcasterIds.add(broadcastID);
            try {
                await sfuHandler.getOrCreateRoom(broadcastID);
                handleBroadcaster(socket, broadcastID);
                respond({ registered: true, sourceType: 'browser', mediaAllowed: true });
            } catch (error) {
                socket.data.sfuBroadcasterIds.delete(broadcastID);
                respond({ error: error.message });
            }
        });
        onSafe(socket, 'viewer', ([broadcastID, username], respond) => {
            if (!sfuHandler.isValidBroadcastID(broadcastID)) {
                respond({ error: 'Invalid broadcast ID' });
                return;
            }
            if (!socket.data.sfuViewerIds) socket.data.sfuViewerIds = new Set();
            socket.data.sfuViewerIds.add(broadcastID);
            handleViewerSfu(socket, broadcastID, sanitizeUsername(username));
            respond({ registered: true });
        });
    } else {
        // P2P mode: original mesh signaling
        onSafe(socket, 'broadcaster', ([broadcastID, token, key], respond) => {
            if (!authorizeBroadcaster(socket, broadcastID, token, key, respond)) return;
            handleBroadcaster(socket, broadcastID);
        });
        onSafe(socket, 'viewer', ([broadcastID, username, isMediaAlive]) => {
            if (!isRoomId(broadcastID)) return;
            handleViewer(socket, broadcastID, sanitizeUsername(username), isMediaAlive === true);
        });
        onSafe(socket, 'offer', ([id, message]) => {
            if (!isBroadcasterOf(socket.id, id)) return;
            socket.to(id).emit('offer', socket.id, message, getIceServers());
        });
        onSafe(socket, 'answer', ([id, message]) => {
            if (!isBroadcasterOf(id, socket.id)) return;
            socket.to(id).emit('answer', socket.id, message);
        });
        onSafe(socket, 'candidate', ([id, message]) => {
            if (!isBroadcasterOf(socket.id, id) && !isBroadcasterOf(id, socket.id)) return;
            socket.to(id).emit('candidate', socket.id, message);
        });
    }

    // Lets the broadcast page check its access before asking for the camera
    onSafe(socket, 'authorizeBroadcaster', ([broadcastID, token, key], respond) => {
        if (authorizeBroadcaster(socket, broadcastID, token, key, respond)) respond({ authorized: true });
    });

    onSafe(socket, 'disconnectViewer', ([broadcastID, viewerId]) => {
        if (!isBroadcasterOf(socket.id, viewerId) || viewers[viewerId].broadcastID !== broadcastID) return;

        const viewerSocket = io.sockets.sockets.get(viewerId);
        if (!viewerSocket) return;

        viewerSocket.emit('viewerDisconnect');
        viewerSocket.disconnect(true);
    });

    onSafe(socket, 'disconnect', ([reason]) => {
        roomOwners.release(socket.id);
        handleDisconnect(socket, reason);
    });
});

function isRoomId(broadcastID) {
    return typeof broadcastID === 'string' && broadcastID !== '';
}

// Socket.io sends to everyone when the target is an empty list, so ids from clients must be checked before relaying
function isBroadcasterOf(broadcasterId, viewerId) {
    if (typeof broadcasterId !== 'string' || typeof viewerId !== 'string') return false;
    const viewer = viewers[viewerId];
    return !!viewer && broadcasters[viewer.broadcastID] === broadcasterId;
}

// Reports the rejection to the client, and reserves the room for this broadcaster when accepted
function authorizeBroadcaster(socket, broadcastID, token, key, respond) {
    let rejection = isRoomId(broadcastID) ? getBroadcasterRejection(socket, token) : 'Invalid broadcast ID';
    if (!rejection && !roomOwners.claim(broadcastID, socket.id, key)) {
        rejection = 'This room already has a broadcaster';
    }
    if (!rejection) return true;
    socket.emit('broadcasterRejected', rejection);
    respond({ error: rejection });
    return false;
}

// Same rules as the /broadcast page: OIDC login when enabled, plus the admin token when required
function getBroadcasterRejection(socket, token) {
    if (OIDC.enabled && !socket.request.oidcAuthenticated) return 'Unauthorized: login required';
    if (adminOnlyBroadcast && !isValidAdminToken(token)) return 'Unauthorized: invalid admin token';
    return null;
}

function handleBroadcaster(socket, broadcastID) {
    broadcasters[broadcastID] = socket.id;
    log.debug('Broadcasters', broadcasters);

    // In SFU mode, send the broadcaster the list of existing viewers
    if (isSFU) {
        // Clean up any stale broadcaster entries from the viewers map
        for (let id in viewers) {
            if (viewers[id]['broadcastID'] == broadcastID && viewers[id]['username'] === 'broadcaster') {
                delete viewers[id];
            }
        }
        const existingViewers = [];
        for (let id in viewers) {
            if (viewers[id]['broadcastID'] == broadcastID) {
                existingViewers.push({ id, username: viewers[id]['username'] });
            }
        }
        if (existingViewers.length > 0) {
            socket.emit('sfuExistingViewers', existingViewers);
        }
    }

    sendToBroadcasterViewers(socket, broadcastID, 'broadcaster');
}

function handleViewer(socket, broadcastID, username, isMediaAlive) {
    // No socket.id in viewers init
    if (!(socket.id in viewers)) viewers[socket.id] = {};
    viewers[socket.id]['broadcastID'] = broadcastID;
    viewers[socket.id]['username'] = username;
    log.debug('Viewers', viewers);
    // From Viewers socket emit to specified broadcaster.id
    if (broadcasters[broadcastID]) {
        socket.to(broadcasters[broadcastID]).emit('viewer', socket.id, getIceServers(), username, isMediaAlive);
    }
}

function handleViewerSfu(socket, broadcastID, username) {
    // SFU mode: track viewer but don't establish P2P
    if (!(socket.id in viewers)) viewers[socket.id] = {};
    viewers[socket.id]['broadcastID'] = broadcastID;
    viewers[socket.id]['username'] = username;
    log.debug('SFU Viewers', viewers);
    // Notify broadcaster about new viewer (for UI peer count)
    if (broadcasters[broadcastID]) {
        //localhost:3000/join/test
        http: socket.to(broadcasters[broadcastID]).emit('viewer', socket.id, null, username);
    }
}

function handleDisconnect(socket, reason) {
    let isViewer = false;
    let isBroadcaster = false;
    // P2P: the other side keeps the media flowing while this one reconnects
    const connectionLost = !isSFU && isConnectionLost(socket, reason);
    // While shutting down nobody left: everyone reconnects, and a page could not even be loaded
    const notifyPeers = isSFU || !shuttingDown;

    // In SFU mode, let mediasoup handler clean up transports/consumers
    const deferredSfuBroadcasterId = isSFU ? sfuHandler.handleSfuDisconnect(socket, broadcasters, viewers, io) : null;

    // Check if socket disconnected is a viewer, if so, delete it from the viewers list and update the broadcaster
    if (socket.id in viewers) {
        if (notifyPeers && viewers[socket.id]['broadcastID'] in broadcasters) {
            socket
                .to(broadcasters[viewers[socket.id]['broadcastID']])
                .emit('disconnectPeer', socket.id, viewers[socket.id]['username'], connectionLost);
        }
        delete viewers[socket.id];
        isViewer = true;
    }
    // Check if socket disconnected is broadcaster, if so, delete it from the broadcasters lists
    for (let broadcastID in broadcasters) {
        if (broadcasters[broadcastID] == socket.id) {
            isBroadcaster = true;
            if (broadcastID !== deferredSfuBroadcasterId) {
                delete broadcasters[broadcastID];
            }
            if (!isSFU && notifyPeers) {
                sendToBroadcasterViewers(socket, broadcastID, 'broadcasterDisconnect', connectionLost);
            }
        }
    }
    log.debug('Disconnected', {
        mode: broadcastingMode,
        reason: reason,
        id: socket.id,
        isViewer: isViewer,
        isBroadcaster: isBroadcaster,
        viewers: viewers,
        broadcasters: broadcasters,
    });
}

function sendToBroadcasterViewers(socket, broadcastID, message, ...args) {
    // From Broadcaster socket emit to all viewers connected to a specified broadcaster.id
    for (let id in viewers) {
        if (viewers[id]['broadcastID'] == broadcastID) socket.to(id).emit(message, ...args);
    }
}

function isValidAdminToken(provided) {
    return isValidToken(provided, adminToken);
}

// Startup logs must not contain secrets
function getLoggableSecurityConfig() {
    const { issuerBaseURL, baseURL, clientID, authRequired } = OIDC.config;
    return {
        oidc: OIDC.enabled
            ? { baseUrlDynamic: OIDC.baseUrlDynamic, issuerBaseURL, baseURL, clientID, authRequired }
            : false,
        iceServers: getIceServers().map(({ urls }) => urls),
        apiKeySecret: ServerApi.isOwnSecret(apiKeySecret) ? 'configured' : 'not configured, the REST API is refused',
    };
}

function getEnvBoolean(key, force_true_if_undefined = false) {
    if (key == undefined && force_true_if_undefined) return true;
    return key == 'true' ? true : false;
}

async function ngrokStart() {
    try {
        await ngrok.authtoken(ngrokAuthToken);
        const listener = await ngrok.forward({ addr: port });
        const tunnelHttps = listener.url();
        log.info('Server is running', {
            trustProxy: trustProxy,
            ...getLoggableSecurityConfig(),
            cors: corsOptions,
            embed: {
                allowedOrigins: embedAllowedOrigins.length ? embedAllowedOrigins : 'any',
                csp: embedCsp ? embedCsp.csp : 'not set (embedding allowed from any origin)',
            },
            ngrokHome: tunnelHttps,
            ngrokBroadcast: `${tunnelHttps}/${broadcast}`,
            ngrokViewer: `${tunnelHttps}/${viewer}`,
            ngrokViewerHome: `${tunnelHttps}/${viewerHome}`,
            apiDocs: apiDocs,
            environment: process.env.NODE_ENV || 'development',
            nodeVersion: process.versions.node,
            app_version: packageJson.version,
        });
    } catch (err) {
        log.warn('[Error] ngrokStart', err);
        await ngrok.kill();
        process.exit(1);
    }
}

async function startServer() {
    // Initialize mediasoup workers if SFU mode
    if (isSFU) {
        if (rtmpEnabled && !rtmpPublishToken) {
            throw new Error('RTMP_PUBLISH_TOKEN is required when RTMP_ENABLED=true');
        }
        await sfuHandler.createWorkers();
        log.info('mediasoup SFU mode enabled', { rtmpEnabled });
    } else {
        log.info('P2P mesh mode enabled');
    }

    server.listen(port, () => {
        if (!ServerApi.isOwnSecret(apiKeySecret)) {
            log.warn(
                'WARNING: API_KEY_SECRET is unset or set to the default value. REST API requests will be rejected until you set your own (e.g. "openssl rand -hex 32")'
            );
        }
        if (ngrokEnabled && ngrokAuthToken) {
            ngrokStart();
        } else {
            log.info('Server is running', {
                broadcastingMode: broadcastingMode,
                trustProxy: trustProxy,
                ...getLoggableSecurityConfig(),
                cors: corsOptions,
                embed: {
                    allowedOrigins: embedAllowedOrigins.length ? embedAllowedOrigins : 'any',
                    csp: embedCsp ? embedCsp.csp : 'not set (embedding allowed from any origin)',
                },
                home: host,
                broadcast: `${host}/${broadcast}`,
                viewer: `${host}/${viewer}`,
                viewerHome: `${host}/${viewerHome}`,
                apiDocs: apiDocs,
                environment: process.env.NODE_ENV || 'development',
                nodeVersion: process.versions.node,
                app_version: packageJson.version,
            });
        }
    });
}

startServer().catch((err) => {
    log.error('Failed to start server', err);
    process.exit(1);
});

// Graceful shutdown: mediasoup registers its own SIGINT/SIGTERM listeners,
// which override the Node default of exiting on those signals.
let shuttingDown = false;

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;

    log.info('Shutting down...', { signal });

    const forceExit = setTimeout(() => {
        log.warn('Forcing shutdown after timeout');
        process.exit(1);
    }, 5000);
    forceExit.unref();

    try {
        io.close();
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        if (isSFU) sfuHandler.closeWorkers();
        if (ngrokEnabled && ngrokAuthToken) await ngrok.kill();
    } catch (err) {
        log.warn('[Error] shutdown', err);
    }

    clearTimeout(forceExit);
    process.exit(0);
}

['SIGINT', 'SIGTERM'].forEach((signal) => process.on(signal, () => shutdown(signal)));

// Handle client errors (malformed/incomplete HTTP requests) gracefully
server.on('clientError', (err, socket) => {
    err.code === 'HPE_HEADER_OVERFLOW' || err.message === 'Parse Error'
        ? log.warn('Client HTTP parse error', { error: err.message, code: err.code })
        : log.warn('Client connection error', { error: err.message, code: err.code });
    if (socket && !socket.destroyed) {
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    }
});
