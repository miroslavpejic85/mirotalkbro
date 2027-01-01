'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setupBroadcaster(overrides) {
    const source = fs.readFileSync(path.join(__dirname, '../public/js/broadcast.js'), 'utf8');
    const extract = (from, to) =>
        source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)) + to.length);
    const handlers = {};
    const calls = [];
    const context = vm.createContext({
        console: { log() {} },
        document: { getElementById: () => null },
        reconnectingOverlay: null,
        broadcastID: 'room',
        adminToken: 'token',
        broadcasterKey: 'key',
        sfuSendTransport: null,
        broadcastStream: {},
        peerConnections: {},
        dataChannels: {},
        connectedViewers: {},
        connectedPeers: {},
        delViewer: (id, username) => calls.push(['delViewer', id, username]),
        getStream: () => calls.push(['getStream']),
        sfuResetState: () => calls.push(['sfuResetState']),
        startBroadcasterSession: async () => calls.push(['startBroadcasterSession']),
        socket: { on: (event, fn) => (handlers[event] = fn), emit: (...args) => calls.push(args) },
        ...overrides,
    });
    vm.runInContext(
        `let broadcastingMode;
        ${extract("socket.on('broadcastingMode'", '\n});')}
        ${extract("socket.on('disconnectPeer'", '\n});')}
        ${extract('function p2pResetState()', '\n}')}`,
        context
    );
    return { handlers, calls, context };
}

test('P2P: a broadcaster that reconnects registers again and drops its old viewers', async () => {
    let closed = 0;
    const { handlers, calls, context } = setupBroadcaster({
        peerConnections: { old: { close: () => closed++ } },
        dataChannels: { old: {} },
        connectedViewers: { old: 'Bob' },
    });
    await handlers.broadcastingMode('p2p');

    assert.equal(closed, 1);
    assert.deepEqual(Object.keys(context.peerConnections), []);
    assert.deepEqual(Object.keys(context.dataChannels), []);
    assert.equal(context.connectedPeers.innerText, 0);
    assert.deepEqual(calls, [
        ['delViewer', 'old', 'Bob'],
        ['broadcaster', 'room', 'token', 'key'],
    ]);

    // The server can still report that old viewer as gone
    assert.doesNotThrow(() => handlers.disconnectPeer('old', 'Bob'));
});

test('the first connection, and a SFU reconnection, keep their own flow', async () => {
    const first = setupBroadcaster({ broadcastStream: null });
    await first.handlers.broadcastingMode('p2p');
    assert.deepEqual(first.calls, [['startBroadcasterSession']]);

    const sfu = setupBroadcaster({ sfuSendTransport: {} });
    await sfu.handlers.broadcastingMode('sfu');
    assert.deepEqual(sfu.calls, [['sfuResetState'], ['getStream']]);
});
