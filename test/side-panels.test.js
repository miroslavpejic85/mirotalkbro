'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pages = {
    broadcast: { messages: 'toggleMessagesForm', viewers: 'toggleViewersForm', settings: 'toggleSettings' },
    viewer: { messages: 'toggleMessages', settings: 'toggleSettings' },
};

function createPanel() {
    const classes = new Set();
    return {
        classList: {
            contains: (name) => classes.has(name),
            remove: (name) => classes.delete(name),
            toggle: (name, force = !classes.has(name)) => (force ? classes.add(name) : classes.delete(name)),
        },
    };
}

function loadPage(page) {
    const source = fs.readFileSync(path.join(__dirname, `../public/js/${page}.js`), 'utf8');
    const context = vm.createContext({
        messagesOpenForm: createPanel(),
        thereIsPeerConnections: () => true,
        syncSettingsVideoPreview: () => {},
    });
    for (const [panel, toggle] of Object.entries(pages[page])) {
        context[`${panel}Form`] = createPanel();
        context[`${panel}FormOpen`] = false;
        const start = source.indexOf(`function ${toggle}(`);
        vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);
    }
    return context;
}

for (const [page, toggles] of Object.entries(pages)) {
    const panels = Object.keys(toggles);
    const openPanels = (context) => panels.filter((p) => context[`${p}Form`].classList.contains('panel-open'));

    for (const first of panels) {
        for (const second of panels.filter((p) => p !== first)) {
            test(`${page}: opening ${second} replaces ${first}`, () => {
                const context = loadPage(page);
                context[toggles[first]]();
                context[toggles[second]]();
                assert.deepEqual(openPanels(context), [second]);
                context[toggles[second]]();
                assert.deepEqual(openPanels(context), []);
            });
        }
    }
}
