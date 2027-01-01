'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { getPeerId, keepPeerId, isConnectionLost } = require('../app/peerSession');

const KEY = 'a'.repeat(36);

// The signaling section of a page, without its DOM
function loadSignaling(file, from, to, globals) {
    const source = fs.readFileSync(path.join(__dirname, '../public/js', file), 'utf8');
    const handlers = {};
    const calls = [];
    const context = vm.createContext({
        console: { log() {} },
        document: { getElementById: () => null },
        window: { location: { origin: '' } },
        getUUID4: () => KEY,
        showReconnecting: (overlay, isMediaAlive) => calls.push(['showReconnecting', isMediaAlive]),
        hideReconnecting() {},
        playSound() {},
        setTimeout: () => 0,
        clearTimeout() {},
        io: {
            connect: () => ({
                connected: true,
                on: (event, fn) => (handlers[event] = fn),
                emit: (...args) => calls.push(args),
            }),
        },
        broadcastID: 'room',
        ...globals,
    });
    const code = source.slice(source.indexOf(from), source.indexOf(to));
    return {
        handlers,
        calls,
        context,
        run: (js) => vm.runInContext(js, context),
        load: () => vm.runInContext(code, context),
    };
}

function createPeer(tracks, connectionState = 'connected') {
    const senders = tracks.map((track) => ({
        track,
        async replaceTrack(newTrack) {
            this.track = newTrack;
        },
    }));
    return { connectionState, getSenders: () => senders, close: () => {} };
}

function setupBroadcaster(globals = {}) {
    const mic = { kind: 'audio' };
    const camera = { kind: 'video' };
    const stream = { tracks: [mic, camera], getTracks: () => [...stream.tracks] };
    const page = loadSignaling('broadcast.js', 'const connectedViewers = {};', '// SFU mode: restore existing', {
        adminToken: 'token',
        broadcasterKey: 'key',
        broadcastStream: stream,
        video: { srcObject: stream },
        connectedPeers: {},
        delViewer: (id) => page.calls.push(['delViewer', id]),
        getStream: () => page.calls.push(['getStream']),
        sfuResetState: () => page.calls.push(['sfuResetState']),
        startBroadcasterSession: async () => page.calls.push(['startBroadcasterSession']),
        RTCPeerConnection: function () {
            page.calls.push(['newConnection']);
            return { ...createPeer([]), addTrack() {}, createOffer: () => new Promise(() => {}) };
        },
        handleDataChannels() {},
        addViewer() {},
        ...globals,
    });
    page.load();
    page.addPeer = (id, peer, readyState = 'open') => {
        Object.assign(page.context, { peer, channel: { readyState } });
        page.run(`peerConnections['${id}'] = peer; dataChannels['${id}'] = channel; connectedViewers['${id}'] = 'Bob'`);
        return peer;
    };
    page.peers = () => page.run('Object.keys(peerConnections).join()');
    page.setOnline = (connected) => page.run(`socket.connected = ${connected}`);
    return { ...page, mic, camera, stream };
}

test('P2P: the broadcaster keeps the live viewers through a restart, and drops the dead ones', async () => {
    const page = setupBroadcaster();
    page.addPeer('live', createPeer([page.mic, page.camera]));
    page.addPeer('dead', createPeer([page.mic, page.camera], 'failed'));
    page.addPeer('left', createPeer([page.mic, page.camera]), 'closed');

    page.setOnline(false);
    page.handlers.disconnect();
    assert.equal(page.peers(), 'live');
    assert.deepEqual(page.calls.at(-1), ['showReconnecting', true]);

    page.setOnline(true);
    page.calls.length = 0;
    await page.handlers.broadcastingMode('p2p');
    page.handlers.viewer('live', [], 'Bob', true);
    assert.deepEqual(page.calls, [['broadcaster', 'room', 'token', 'key']]);
});

test('P2P: a viewer is connected again when its media is lost or the source changed', () => {
    const page = setupBroadcaster();
    const isConnectedAgain = (peer, isMediaAlive) => {
        page.addPeer('bob', peer);
        page.calls.length = 0;
        page.handlers.viewer('bob', [], 'Bob', isMediaAlive);
        return page.calls.some(([name]) => name === 'newConnection');
    };
    const tracks = [page.mic, page.camera];
    assert.equal(isConnectedAgain(createPeer(tracks), true), false);
    assert.equal(isConnectedAgain(createPeer(tracks), false), true);
    assert.equal(isConnectedAgain(createPeer(tracks, 'disconnected'), true), true);
    assert.equal(isConnectedAgain(createPeer([page.mic, { kind: 'video' }]), true), true);
});

test('P2P: a source changed while offline reaches the viewers, without queuing a registration', () => {
    const page = setupBroadcaster();
    const peer = page.addPeer('bob', createPeer([page.mic, page.camera]));
    page.setOnline(false);
    page.handlers.disconnect();
    page.calls.length = 0;

    const screen = { kind: 'video' };
    page.stream.tracks = [page.mic, screen];
    page.run('p2pRegisterBroadcaster()');
    assert.deepEqual(
        peer.getSenders().map(({ track }) => track),
        [page.mic, screen]
    );
    assert.deepEqual(page.calls, []);
});

test('P2P: a viewer that only lost the server is kept, one that left is removed', () => {
    const page = setupBroadcaster();
    page.addPeer('bob', createPeer([page.mic, page.camera]));
    page.handlers.disconnectPeer('bob', 'Bob', true);
    assert.equal(page.peers(), 'bob');
    page.handlers.disconnectPeer('bob', 'Bob', false);
    assert.equal(page.peers(), '');
});

test('the first connection, and a SFU reconnection, keep their own flow', async () => {
    const first = setupBroadcaster({ broadcastStream: null });
    await first.handlers.broadcastingMode('p2p');
    assert.deepEqual(first.calls, [['startBroadcasterSession']]);

    const sfu = setupBroadcaster();
    sfu.run('sfuSendTransport = {}');
    await sfu.handlers.broadcastingMode('sfu');
    assert.deepEqual(sfu.calls, [['sfuResetState'], ['getStream']]);
});

test('P2P: a viewer reloads when the broadcaster leaves, not when it is reconnecting', () => {
    let reloads = 0;
    const page = loadSignaling('viewer.js', 'let peerConnection;', '// SFU Mode: mediasoup client logic', {
        username: 'Bob',
        location: { reload: () => reloads++ },
    });
    page.load();
    page.run(`peerConnection = { connectionState: 'connected' }; dataChannel = { readyState: 'open' }`);
    page.handlers.broadcasterDisconnect(true);
    assert.equal(reloads, 0);
    page.run('p2pJoinBroadcast()');
    assert.deepEqual(page.calls, [['viewer', 'room', 'Bob', true]]);

    page.handlers.broadcasterDisconnect(false);
    page.run(`peerConnection.connectionState = 'failed'`);
    page.handlers.broadcasterDisconnect(true);
    assert.equal(reloads, 2);
});

test('the peer id is stable, does not reveal its key, and needs a strong one', () => {
    const id = getPeerId({ sessionKey: KEY });
    assert.equal(id, getPeerId({ sessionKey: KEY }));
    assert.notEqual(id, getPeerId({ sessionKey: 'b'.repeat(36) }));
    assert.ok(!id.includes(KEY));
    for (const sessionKey of [undefined, '', 'short', {}, ['a'.repeat(36)], `${KEY}!`]) {
        assert.equal(getPeerId({ sessionKey }), null);
    }
    assert.equal(getPeerId(undefined), null);
});

test('a page that is back before its old connection timed out replaces it', () => {
    const sockets = new Map();
    const old = { data: {}, disconnect: (close) => (old.closed = close) };
    sockets.set(getPeerId({ sessionKey: KEY }), old);
    const socket = { id: 'random', data: {}, handshake: { auth: { sessionKey: KEY } } };
    keepPeerId({ sockets: { sockets } })(socket, () => {});

    assert.equal(socket.id, getPeerId({ sessionKey: KEY }));
    assert.equal(old.closed, true);
    assert.equal(isConnectionLost(old, 'server namespace disconnect'), true);
    assert.equal(isConnectionLost(socket, 'ping timeout'), true);
    assert.equal(isConnectionLost(socket, 'client namespace disconnect'), false);
});
