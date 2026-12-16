import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
function harness() {
  let loaded;
  const effects = [], subscriptions = new Set(), calls = [];
  const state = { session: 'one', current: { id: 'old', kind: 'files', contentId: 'sidebar://files' }, failed: false, failOpen: false, opened: [] };
  const entry = { providerId: 'test', id: 'terminal', kind: 'terminal', title: () => 'Terminal' };
  let entries = [entry];
  let hook = 0;
  const React = {
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore(subscribe, snapshot) { effects.push(subscribe(() => {})); return snapshot(); },
    useState() {
      const index = hook++;
      if (index === 0) return [{ isConnected: true }, () => {}];
      if (index === 1) return [state.current?.kind, () => {}];
      return [state.failed, (value) => { state.failed = value; }];
    },
    useLayoutEffect: () => {},
    useEffect: () => {},
  };
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load(value) { loaded = value; } } },
  });
  assert.equal(loaded.id, '@nanoai-dev/dsh-desktop-sidebar-rail');
  const plugin = loaded.factory((name) => {
    if (name === 'react') return React;
    assert.equal(name, 'react-dom');
    return { createPortal: (content) => content };
  });
  const observe = () => { const listener = {}; subscriptions.add(listener); return () => subscriptions.delete(listener); };
  const scope = {
    sidebarRightTabs: { subscribe: observe, guide: () => entries },
    sidebarRight: {
      mounted: { subscribe: observe, getSnapshot: () => state.session },
      openTabs: { getSnapshot: () => state.opened },
      active: () => state.current,
      isExpanded: () => state.expanded !== false,
      toggleExpanded() { state.expanded = !scope.sidebarRight.isExpanded(); },
      openTab(kind, options) { if (state.failOpen) throw Error('open failed'); calls.push({ kind, options }); },
      focus(id) { calls.push({ focus: id }); },
    },
    slots: {
      inject(name, callback) { assert.equal(name, 'shell.overlay'); effects.push(callback()); },
      register(options, component) {
        assert.equal(options.name, 'shell.overlay');
        assert.equal(options.locale, 'desktopSidebarRail');
        scope.component = component;
        return () => { scope.component = null; };
      },
    },
  };
  let optional;
  const ctx = {
    effect(callback) { effects.push(callback()); },
    locale: { register(namespace, dictionaries) { assert.equal(namespace, 'desktopSidebarRail'); assert.ok(dictionaries.zh.rail && dictionaries.en.failed); return () => {}; } },
    inject(names, callback) { assert.equal([...names].join(','), 'sidebarRightTabs,sidebarRight'); optional = callback; },
  };
  plugin.apply(ctx);
  assert.equal(scope.component, undefined, 'absent sidebar services leave boot unblocked');
  optional(scope);
  const render = () => { hook = 0; return scope.component({ t: (key) => key }); };
  const button = () => render().children[1].children[0][0];
  return { state, scope, calls, render, button, entry, subscriptions,
    setEntries(value) { entries = value; },
    dispose() { for (const release of effects.reverse()) release?.(); },
  };
}

test('official seat, optional services, observable sources and disposal', () => {
  const h = harness();
  const tree = h.render();
  assert.equal(tree.children[1].type, 'nav');
  assert.equal(tree.children[1].props['aria-label'], 'rail');
  assert.equal(h.subscriptions.size, 2);
  h.dispose();
  assert.equal(h.subscriptions.size, 0);
  assert.equal(h.scope.component, null);
});

test('preserve current tab, same-kind no-op and empty-pane open', () => {
  const h = harness();
  const button = h.button();
  assert.equal(button.props['aria-label'], 'Terminal');
  button.props.onClick();
  assert.equal(JSON.stringify(h.calls), '[{"kind":"terminal","options":{"revealIfOpened":true}}]');
  h.state.current = { id: 'term', kind: 'terminal', contentId: 'sidebar://terminal/term' };
  h.button().props.onClick();
  assert.equal(h.calls.length, 1);
  h.state.expanded = false;
  h.button().props.onClick();
  assert.equal(h.state.expanded, true, 'same-kind click reopens a collapsed sidebar');
  assert.equal(h.calls.length, 1, 'reopening retains the existing tab');
  h.button().props.onClick();
  assert.equal(h.state.expanded, true, 'same-kind click never collapses an expanded sidebar');
  h.state.current = undefined;
  h.button().props.onClick();
  assert.equal(h.calls[1].options.revealIfOpened, true);
  h.dispose();
});

test('returns to an existing feature in the current session without selecting a resource', () => {
  const h = harness();
  h.state.opened = [
    { sessionId: 'other', tabId: 'other-terminal', kind: 'terminal', contentId: 'sidebar://terminal/other' },
    { sessionId: 'one', tabId: 'preview', kind: 'terminal', contentId: 'dsh-resource://file/a' },
    { sessionId: 'one', tabId: 'temporary', kind: 'terminal', contentId: 'sidebar://terminal/content/one' },
    { sessionId: 'one', tabId: 'terminal-1', kind: 'terminal', contentId: 'sidebar://terminal/one' },
  ];
  h.button().props.onClick();
  assert.equal(JSON.stringify(h.calls), '[{"focus":"terminal-1"}]');
  h.state.opened = h.state.opened.filter(tab => tab.tabId !== 'terminal-1');
  h.button().props.onClick();
  assert.equal(h.calls[1].options.revealIfOpened, true);
  h.dispose();
});

test('returns to the last visited instance and forgets a closed instance', () => {
  const h = harness();
  h.state.opened = [
    { sessionId: 'one', tabId: 'first', kind: 'terminal', contentId: 'sidebar://terminal/first' },
    { sessionId: 'one', tabId: 'second', kind: 'terminal', contentId: 'sidebar://terminal/second' },
  ];
  h.state.current = { id: 'second', kind: 'terminal', contentId: 'sidebar://terminal/second' };
  h.button().props.onClick();
  h.state.current = { id: 'old', kind: 'files', contentId: 'sidebar://files' };
  h.button().props.onClick();
  assert.equal(h.calls[0].focus, 'second');
  h.state.opened.pop();
  h.button().props.onClick();
  assert.equal(h.calls[1].focus, 'first');
  h.dispose();
});

test('session/registry changes and recoverable navigation error', () => {
  const h = harness();
  h.state.session = undefined;
  assert.equal(h.render(), null);
  h.state.session = 'two';
  h.setEntries([]);
  assert.equal(h.render(), null);
  h.setEntries([h.entry]);
  h.state.failOpen = true;
  h.button().props.onClick();
  assert.equal(h.state.failed, true);
  assert.equal(h.render().children[1].children[1].props.role, 'alert');
  h.state.failOpen = false;
  h.button().props.onClick();
  assert.equal(h.state.failed, false);
  h.dispose();
});

test('manifest resources and no manual React root or private service wiring', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(manifest.dsh.client.immediately, true);
  for (const lang of ['en', 'zh']) {
    const locale = JSON.parse(readFileSync(new URL(`../locale/${lang}.json`, import.meta.url)));
    assert.ok(locale.meta.title && locale.meta.description);
  }
  for (const value of [manifest.exports['.'], manifest.exports['./client'], manifest.exports['./icon'], manifest.dsh.bundle.patch]) {
    assert.ok(existsSync(new URL(`../${value}`, import.meta.url)), value);
  }
  assert.ok(existsSync(new URL('../LICENSE', import.meta.url)));
  assert.ok(manifest.files.includes('LICENSE'));
  assert.doesNotMatch(source, /createRoot|internal\/service|navigator/);
});

test('localized docs include screenshots and installation instructions', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  const documents = [['en', 'README.md'], ['zh', 'README.zh-CN.md']].map(([lang, file]) => {
    const locale = JSON.parse(readFileSync(new URL(`../locale/${lang}.json`, import.meta.url)));
    const document = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(manifest.files.includes(file), `${file} must be shipped`);
    assert.equal(document.split('\n')[0], `# ${locale.meta.title}`);
    assert.notEqual(locale.meta.title, manifest.name, 'display names must be human-readable');
    const image = document.match(/!\[[^\]]+\]\((docs\/screenshots\/[^)]+\.png)\)/);
    assert.ok(image, `${file} needs a labeled local screenshot`);
    assert.ok(existsSync(new URL(`../${image[1]}`, import.meta.url)));
    assert.ok(document.includes(`dsh plugin --profile web add ${manifest.name}`));
    return document;
  });
  assert.notEqual(documents[0], documents[1], 'locales must have separate complete documents');
  assert.ok(manifest.files.includes('docs/'), 'screenshots and developer notes must ship');
  const screenshot = readFileSync(new URL('../docs/screenshots/sidebar-rail.png', import.meta.url));
  assert.equal(screenshot.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'screenshot must be a PNG');
  assert.ok(existsSync(new URL('../docs/DEVELOPMENT.md', import.meta.url)));
});

test('exported icon uses flat neutral grayscale artwork', () => {
  const icon = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8');
  const colors = [...icon.matchAll(/#[0-9a-f]{6}|#[0-9a-f]{3}\b/gi)].map(([color]) => color.slice(1));
  assert.ok(colors.length > 0);
  for (const color of colors) {
    const channels = color.length === 3 ? [...color] : color.match(/../g);
    assert.ok(channels.every((channel) => channel.toLowerCase() === channels[0].toLowerCase()), color);
  }
  assert.doesNotMatch(icon, /gradient|filter|shadow/i);
});
