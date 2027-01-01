'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/js/broadcast.js'), 'utf8');

function load(context, ...names) {
    vm.createContext(context);
    for (const name of names) {
        const start = source.indexOf(`function ${name}(`);
        vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);
    }
    return context;
}

test('rebuilding the broadcast while a file is streamed keeps the local listening connected', () => {
    const outputs = new Set(['monitor']);
    const fileSource = {
        connect: (node) => outputs.add(node),
        disconnect: (node) => (node ? outputs.delete(node) : outputs.clear()),
    };
    const createMediaStreamDestination = () => ({ stream: { getAudioTracks: () => ['mix'] } });
    const fileShare = { fileSource, audioContext: { createMediaStreamDestination }, destination: null };
    const context = load({ fileShare, hasVideoTrack: () => false, MediaStream: class {} }, 'composeFileShareStream');
    const camera = { getAudioTracks: () => [] };

    context.composeFileShareStream(camera);
    context.composeFileShareStream(camera);

    assert.deepEqual([...outputs], ['monitor', fileShare.destination]);
});

test('Firefox captures the file through the canvas, which keeps sending frames while paused', () => {
    const stream = (track) => ({ getVideoTracks: () => [track], getAudioTracks: () => [] });
    const share = {
        player: { captureStream: () => stream('element') },
        canvas: { captureStream: () => stream('canvas') },
    };
    const capture = (engine) =>
        load({ result: { engine: { name: engine } } }, 'captureFileVideoTrack').captureFileVideoTrack(share);

    assert.equal(capture('Gecko'), 'canvas');
    assert.equal(capture('Blink'), 'element');
});
