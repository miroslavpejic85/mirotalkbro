'use strict';

const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sfuHandler = require('../app/mediasoup-handler');

const broadcastID = 'join-test';

function createViewerTransport() {
    const handlers = {};
    const socket = {
        id: 'alice',
        data: { sfuViewerIds: new Set([broadcastID]) },
        on: (event, fn) => (handlers[event] = fn),
    };
    sfuHandler.handleSfuConnection(socket, {}, {}, {});
    return new Promise((resolve) => handlers['sfu-createViewerTransport']({ broadcastID, username: 'alice' }, resolve));
}

afterEach(() => delete sfuHandler.sfuRooms[broadcastID]);

test('SFU: a viewer joining before the broadcaster is told to wait', async () => {
    assert.deepEqual(await createViewerTransport(), { notLive: true });
});

test('SFU: the viewer transport lists a producer added while it was being created', async () => {
    const room = { broadcasterSocketId: 'host', viewers: new Map(), producers: new Map() };
    room.producers.set('p1', { id: 'p1', kind: 'audio' });
    room.router = {
        createWebRtcTransport: async () => {
            room.producers.set('p2', { id: 'p2', kind: 'video' });
            return { id: 't1', on() {}, async setMaxIncomingBitrate() {} };
        },
    };
    sfuHandler.sfuRooms[broadcastID] = room;

    const { id, producers } = await createViewerTransport();
    assert.equal(id, 't1');
    assert.deepEqual(producers, [
        { producerId: 'p1', kind: 'audio' },
        { producerId: 'p2', kind: 'video' },
    ]);
    assert.ok(room.viewers.has('alice'));
});

test('the viewer playout buffer is raised in small steps up to the target, once', () => {
    const source = fs.readFileSync(path.join(__dirname, '../public/js/utils.js'), 'utf8');
    const start = source.indexOf('function applySfuJitterBuffer(');
    const timers = new Set();
    const context = vm.createContext({
        sfuTuning: { viewerJitterBufferTarget: 90 },
        setInterval: (fn) => (timers.add(fn), fn),
        clearInterval: (fn) => timers.delete(fn),
    });
    vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);

    const applied = [];
    const rtpReceiver = {
        get jitterBufferTarget() {
            return applied.at(-1) ?? null;
        },
        set jitterBufferTarget(value) {
            applied.push(value);
        },
    };
    context.applySfuJitterBuffer({ rtpReceiver });
    context.applySfuJitterBuffer({ rtpReceiver });
    assert.equal(timers.size, 1);
    for (let i = 0; i < 10; i++) timers.forEach((fn) => fn());

    assert.deepEqual(applied, [20, 40, 60, 80, 90]);
    assert.equal(timers.size, 0);
});
