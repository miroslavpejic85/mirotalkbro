'use strict';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sfuHandler = require('../app/mediasoup-handler');

const broadcastID = 'chat-test';
let sent, sockets;

function connect(id, role) {
    const handlers = {};
    const socket = { id, data: { [role]: new Set([broadcastID]) }, on: (event, fn) => (handlers[event] = fn) };
    const io = { to: (to) => ({ emit: (event, message) => sent.push({ to, ...message }) }) };
    sfuHandler.handleSfuConnection(socket, io, {}, {});
    return (method, action, targetId) => handlers['sfu-dataMessage']({ broadcastID, method, action, targetId });
}

beforeEach(() => {
    sent = [];
    sfuHandler.sfuRooms[broadcastID] = {
        broadcasterSocketId: 'host',
        viewers: new Map([
            ['alice', { username: 'Alice' }],
            ['bob', { username: 'Bob' }],
        ]),
    };
    sockets = {
        host: connect('host', 'sfuBroadcasterIds'),
        alice: connect('alice', 'sfuViewerIds'),
    };
});

afterEach(() => delete sfuHandler.sfuRooms[broadcastID]);

test('SFU: the broadcaster can delete any message and clear the chat for all viewers', () => {
    sockets.host('deleteMessage', { id: 'alice', messageId: 'm1' }, '*');
    sockets.host('clearMessages', {}, '*');
    assert.deepEqual(sent, [
        { to: 'alice', method: 'deleteMessage', action: { id: 'alice', messageId: 'm1' } },
        { to: 'bob', method: 'deleteMessage', action: { id: 'alice', messageId: 'm1' } },
        { to: 'alice', method: 'clearMessages', action: {} },
        { to: 'bob', method: 'clearMessages', action: {} },
    ]);
});

test('SFU: a viewer deletes only as itself and cannot clear the chat', () => {
    sockets.alice('deleteMessage', { id: 'bob', messageId: 'm1' });
    sockets.alice('deleteMessage', { id: 'host', messageId: 'm2' }, 'bob');
    sockets.alice('clearMessages', {});
    sockets.alice('clearMessages', {}, 'bob');
    sockets.alice('deleteMessage', null);
    assert.deepEqual(sent, [
        { to: 'host', method: 'deleteMessage', action: { id: 'alice', messageId: 'm1' } },
        { to: 'bob', method: 'deleteMessage', action: { id: 'alice', messageId: 'm1' } },
        { to: 'host', method: 'deleteMessage', action: { id: 'alice', messageId: 'm2' } },
        { to: 'bob', method: 'deleteMessage', action: { id: 'alice', messageId: 'm2' } },
    ]);
});

test('SFU: a viewer cannot send moderation commands to other viewers', () => {
    for (const method of ['mute', 'hide', 'disconnect']) {
        sockets.alice(method, {}, 'bob');
        sockets.alice(method, {});
    }
    assert.deepEqual(sent, []);

    sockets.host('mute', {}, 'bob');
    assert.deepEqual(sent, [{ to: 'bob', method: 'mute', action: {} }]);
});

test('SFU: a viewer cannot forge the sender of its messages and status', () => {
    const forged = { id: 'bob', username: 'Host', isBroadcaster: true };
    sockets.alice('message', { ...forged, messageId: 'm1', message: 'hi' });
    sockets.alice('audio', { ...forged, enabled: true });
    const message = { id: 'alice', messageId: 'm1', username: 'Alice', message: 'hi' };
    assert.deepEqual(sent, [
        { to: 'host', method: 'message', action: message },
        { to: 'bob', method: 'message', action: message },
        { to: 'host', method: 'audio', action: { id: 'alice', username: 'Alice', enabled: true } },
    ]);
});

test('P2P: the broadcaster relays viewer data under the real sender identity', () => {
    const source = fs.readFileSync(path.join(__dirname, '../public/js/broadcast.js'), 'utf8');
    const removed = [];
    const context = vm.createContext({
        console: { log() {}, error() {} },
        broadcastingMode: 'p2p',
        socket: { id: 'host' },
        peerConnections: { alice: { createDataChannel: () => ({}) } },
        dataChannels: { bob: {} },
        connectedViewers: { alice: 'Alice' },
        isSpeechSynthesisSupported: false,
        appendMessage() {},
        messagesArea: {},
        allMessages: [],
        removeChatMessage: (area, messages, action) => removed.push({ ...action }),
        sendToViewersDataChannel: (method, action, to) => sent.push({ to, method, action: { ...action } }),
    });
    for (const name of [
        'handleDataChannels',
        'sanitizeViewerData',
        'handleDataChannelMessage',
        'relayToOtherViewers',
    ]) {
        const start = source.indexOf(`function ${name}(`);
        vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);
    }
    context.handleDataChannels('alice');
    const channel = {};
    context.peerConnections.alice.ondatachannel({ channel });

    channel.onmessage({ data: JSON.stringify({ method: 'deleteMessage', action: { id: 'bob', messageId: 'm1' } }) });
    channel.onmessage({ data: JSON.stringify({ method: 'clearMessages', action: {} }) });
    const forged = { id: 'bob', messageId: 'm2', username: 'Host', message: 'hi', isBroadcaster: true };
    channel.onmessage({ data: JSON.stringify({ method: 'message', action: forged }) });

    assert.deepEqual(removed, [{ id: 'alice', messageId: 'm1' }]);
    assert.deepEqual(sent, [
        { to: 'bob', method: 'deleteMessage', action: { id: 'alice', messageId: 'm1' } },
        {
            to: 'bob',
            method: 'message',
            action: { id: 'alice', messageId: 'm2', username: 'Alice', message: 'hi' },
        },
    ]);
});

test('Chat: message time pads minutes and seconds with a leading zero', () => {
    const source = fs.readFileSync(path.join(__dirname, '../public/js/utils.js'), 'utf8');
    const getTime = (...time) => {
        class FixedDate extends Date {
            constructor() {
                super(2026, 0, 1, ...time);
            }
        }
        return vm.runInNewContext(`${source}; getTime()`, { Date: FixedDate });
    };

    assert.equal(getTime(3, 10, 2), '3:10:02');
    assert.equal(getTime(3, 5, 0), '3:05:00');
    assert.equal(getTime(15, 43, 13), '15:43:13');
});
