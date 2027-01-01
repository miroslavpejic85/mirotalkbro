'use strict';

const crypto = require('crypto');

const logs = require('./logs');
const log = new logs('security');

// How long a room stays reserved for its broadcaster after a disconnect (page refresh, network drop)
const OWNER_GRACE_PERIOD_MS = 30000;

// Published in .env.template: anyone could forge a login session with it
const DEFAULT_SESSION_SECRET = 'mirotalk-bro-oidc-secret';

const isSafeSessionSecret = (secret) => !!secret?.trim() && secret.trim() !== DEFAULT_SESSION_SECRET;

// The configured SESSION_SECRET, or a random one (sessions end at restart) if missing or publicly known
function getSessionSecret(secret) {
    return isSafeSessionSecret(secret) ? secret : crypto.randomBytes(32).toString('hex');
}

// HMAC-based constant-time token comparison (avoids length and timing leaks)
function isValidToken(provided, expected) {
    if (typeof provided !== 'string') return false;
    if (typeof expected !== 'string' || !expected) return false;
    const hmac = (val) => crypto.createHmac('sha256', 'token-cmp').update(val).digest();
    return crypto.timingSafeEqual(hmac(provided), hmac(expected));
}

/**
 * Registers a socket handler as `handler(args, callback)`.
 *
 * Packets come from untrusted clients: the callback is always callable and errors
 * are caught, since an uncaught one would stop the server for everyone.
 */
function onSafe(socket, event, handler) {
    socket.on(event, async (...args) => {
        const callback = typeof args.at(-1) === 'function' ? args.pop() : () => {};
        try {
            await handler(args, callback);
        } catch (error) {
            log.warn('Socket event failed', { event, socketId: socket.id, error: error.message });
        }
    });
}

function sanitizeUsername(username) {
    return typeof username === 'string' && username.trim() ? username : 'Viewer';
}

function redactUrl(url) {
    return url.replace(/([?&]token=)[^&#]*/gi, '$1[REDACTED]');
}

function redactHeaders(headers) {
    const redacted = { ...headers };
    for (const name of ['authorization', 'cookie']) {
        if (redacted[name]) redacted[name] = '[REDACTED]';
    }
    if (redacted.referer) redacted.referer = redactUrl(redacted.referer);
    return redacted;
}

/**
 * Tracks which broadcaster owns each room, so that knowing a room ID is not enough to take it over.
 *
 * The first broadcaster owns the room. Another socket can only claim it with the same
 * browser key, or once the owner has been gone for the grace period.
 */
class RoomOwners {
    constructor(gracePeriodMs = OWNER_GRACE_PERIOD_MS) {
        this.gracePeriodMs = gracePeriodMs;
        this.owners = new Map(); // broadcastID -> { socketId, key, releaseTimer }
    }

    claim(broadcastID, socketId, key) {
        const owner = this.owners.get(broadcastID);
        if (!owner) {
            this.owners.set(broadcastID, { socketId, key, releaseTimer: null });
            return true;
        }
        if (owner.socketId !== socketId && !isValidToken(key, owner.key)) return false;
        clearTimeout(owner.releaseTimer);
        owner.releaseTimer = null;
        owner.socketId = socketId;
        return true;
    }

    release(socketId) {
        for (const [broadcastID, owner] of this.owners) {
            if (owner.socketId !== socketId) continue;
            clearTimeout(owner.releaseTimer);
            owner.releaseTimer = setTimeout(() => this.owners.delete(broadcastID), this.gracePeriodMs);
            owner.releaseTimer.unref();
        }
    }
}

module.exports = {
    isSafeSessionSecret,
    getSessionSecret,
    isValidToken,
    onSafe,
    sanitizeUsername,
    redactUrl,
    redactHeaders,
    RoomOwners,
};
