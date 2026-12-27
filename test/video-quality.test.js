'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '../public', file), 'utf8');
const source = read('js/broadcast.js');
const [selectHtml] = read('views/broadcast.html').match(/<select id="videoQualitySelect"[\s\S]*?<\/select>/);
const qualities = [...selectHtml.matchAll(/<option value="(.+?)"/g)].map(([, value]) => value);

let context, select;

beforeEach(() => {
    select = {
        options: qualities.map((value) => ({ value, hidden: false, disabled: false })),
        selectedIndex: 0,
        get value() {
            return this.options[this.selectedIndex].value;
        },
    };
    context = vm.createContext({ videoQualitySelect: select, localStorage: {} });
    for (const name of ['getVideoQualityMap', 'limitVideoQualityToCamera']) {
        const start = source.indexOf(`function ${name}(`);
        vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);
    }
});

const camera = (width, height) => ({ getCapabilities: () => ({ width: { max: width }, height: { max: height } }) });
const offered = () => select.options.filter((o) => !o.hidden && !o.disabled).map((o) => o.value);
const choose = (value) => {
    select.selectedIndex = context.localStorage.videoQualitySelectedIndex = qualities.indexOf(value);
};

test('offers only the qualities up to the camera maximum, in any orientation', () => {
    for (const track of [camera(1920, 1080), camera(1080, 1920)]) {
        context.limitVideoQualityToCamera(track);
        assert.deepEqual(offered(), ['default', 'qvga', 'vga', 'hd', 'fhd']);
    }
});

test('offers every quality for a screen share or when the capabilities are unknown', () => {
    for (const track of [null, {}, { getCapabilities: () => ({}) }]) {
        context.limitVideoQualityToCamera(camera(640, 480));
        assert.deepEqual(offered(), ['default', 'qvga', 'vga']);
        context.limitVideoQualityToCamera(track);
        assert.deepEqual(offered(), qualities);
    }
});

test('keeps a supported saved quality and resets an unsupported one', () => {
    choose('hd');
    context.limitVideoQualityToCamera(camera(1280, 720));
    assert.equal(select.value, 'hd');

    context.limitVideoQualityToCamera(camera(640, 480));
    assert.equal(select.value, 'default');
    assert.equal(context.localStorage.videoQualitySelectedIndex, 0);
});
