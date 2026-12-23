'use strict';

const http = require('http');
const express = require('express');
const { auth } = require('express-openid-connect');

/**
 * OIDC session check for Socket.IO.
 *
 * Socket.IO is attached to the raw HTTP server, so its requests never reach the
 * Express OIDC middleware. This returns a function that tells whether a raw
 * request carries a valid OIDC session cookie.
 *
 * The check runs on a detached request/response pair: Express would otherwise
 * change the ones Engine.IO is using, and WebSocket upgrades have no response.
 */
function createOidcSessionCheck(oidcConfig) {
    const app = express();
    app.use(
        auth({
            ...oidcConfig,
            // Unset when only dynamic base URLs are configured; not used to read a session
            baseURL: oidcConfig.baseURL || 'http://localhost',
            // Report the session state instead of redirecting to the login page
            authRequired: false,
        })
    );

    return (req) =>
        new Promise((resolve) => {
            const sessionReq = new http.IncomingMessage(null);
            sessionReq.method = 'GET';
            sessionReq.url = '/';
            sessionReq.headers = { cookie: req.headers.cookie };
            app(sessionReq, new http.ServerResponse(sessionReq), (err) => {
                resolve(!err && sessionReq.oidc.isAuthenticated());
            });
        });
}

module.exports = { createOidcSessionCheck };
