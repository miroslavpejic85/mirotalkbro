'use strict';

const crypto = require('crypto');

const SESSION_KEY_PATTERN = /^[\w-]{32,128}$/;

// The signaling connection dropped, the page itself did not leave: its peer connections can still be alive
const CONNECTION_LOST_REASONS = new Set(['transport close', 'transport error', 'ping timeout']);

/**
 * Stable peer id across reconnections and server restarts. It is derived from a secret known only by the page,
 * so the other peers, who know the id, can't take it over.
 * @param {object} auth Socket.IO handshake auth
 * @returns {string|null} null without a valid key
 */
function getPeerId(auth) {
    const key = auth?.sessionKey;
    if (typeof key !== 'string' || !SESSION_KEY_PATTERN.test(key)) return null;
    return crypto.createHash('sha256').update(`mirotalkbro-peer:${key}`).digest('hex').slice(0, 32);
}

/**
 * Socket.IO middleware: gives a page that reconnects the same socket.id it had before
 * @param {object} io
 */
function keepPeerId(io) {
    return (socket, next) => {
        const peerId = getPeerId(socket.handshake.auth);
        if (peerId) {
            const previousSocket = io.sockets.sockets.get(peerId);
            if (previousSocket) {
                // The page is back before its old connection timed out
                previousSocket.data.replaced = true;
                previousSocket.disconnect(true);
            }
            socket.id = peerId;
        }
        next();
    };
}

/**
 * @param {object} socket
 * @param {string} reason Socket.IO disconnect reason
 * @returns {boolean} false if the peer left on purpose
 */
function isConnectionLost(socket, reason) {
    return socket.data.replaced === true || CONNECTION_LOST_REASONS.has(reason);
}

module.exports = { getPeerId, keepPeerId, isConnectionLost };
