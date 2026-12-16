import assert from 'node:assert/strict';
import { test } from 'node:test';

test('client mounts a rail, navigates, and restores sidebar padding', async () => {
  let registration, Rail, cleanup, scheduled, value = '12px', priority = '', current = { id: 'tab-1', kind: 'files', contentId: 'sidebar://files' };
  let expanded = false;
  const calls = [], states = [], tabs = [{ id: 'tab-1', kind: 'files' }];
  let stateIndex = 0;
  const body = { style: {
    getPropertyValue: () => value, getPropertyPriority: () => priority,
    setProperty: (_key, v, p) => { value = v; priority = p || ''; },
    removeProperty: () => { value = ''; priority = ''; },
  }, hasAttribute: () => false, querySelector: () => ({}) };
  const panel = { isConnected: true, dataset: { sidebarRightSession: 'session-1' }, firstElementChild: body,
    matches: () => true, closest: () => null, append: node => { node.isConnected = true; } };
  const React = {
    Fragment: 'fragment', createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
    useState: initial => { const i = stateIndex++; if (!(i in states)) states[i] = initial; return [states[i], v => { states[i] = v; }]; },
    useLayoutEffect: fn => { if (!cleanup) cleanup = fn(); }, useEffect: () => {},
  };
  const sidebar = { mounted: { subscribe() {}, getSnapshot: () => 'session-1' }, active: () => current,
    openTabs: { getSnapshot: () => tabs.map(tab => ({ ...tab, tabId: tab.id, sessionId: 'session-1' })) },
    isExpanded: () => expanded, toggleExpanded: () => { expanded = true; calls.push('expand'); },
    openTab: (kind, options) => {
      calls.push([kind, options]);
      if (options?.replaceTab) tabs.splice(tabs.findIndex(tab => tab.id === options.replaceTab), 1);
      current = tabs.find(tab => tab.kind === kind) ?? { id: `tab-${tabs.length + 1}`, kind };
      if (!tabs.includes(current)) tabs.push(current);
    } };
  const entries = ['files', 'terminal'].map(kind => ({ id: kind, providerId: 'provider', kind, title: () => kind }));
  const scope = { sidebarRight: sidebar, sidebarRightTabs: { subscribe() {}, guide: () => entries },
    slots: { inject: (_slot, fn) => fn(), register: (_options, component) => { Rail = component; } } };
  const names = ['window', 'document', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle'];
  const previous = new Map(names.map(name => [name, globalThis[name]]));
  Object.assign(globalThis, {
    window: { __ModuleLoader__: { load: value => { registration = value; } } },
    document: { body: {}, querySelectorAll: () => [panel], createElement: () => ({ isConnected: false, setAttribute() {}, remove() { this.isConnected = false; } }), addEventListener() {}, removeEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: fn => { scheduled = fn; return 1; }, cancelAnimationFrame() {},
    getComputedStyle: () => ({ paddingRight: '12px' }),
  });
  try {
    await import('../client.js?interaction');
    const plugin = registration.factory(name => name === 'react' ? React : { createPortal: (element, mount) => ({ element, mount }) });
    plugin.apply({ effect: fn => fn(), locale: { register() {} }, inject: (_names, fn) => fn(scope) });
    const render = () => { stateIndex = 0; return Rail({ t: key => key }); };
    assert.equal(render(), null);
    scheduled();
    assert.equal(value, 'calc(12px + 40px)');
    const portal = render();
    assert.equal(portal.mount.isConnected, true);
    const buttons = portal.element.children[1].children[0];
    assert.equal(buttons[0].props['aria-pressed'], true);
    buttons[0].props.onClick();
    buttons[1].props.onClick();
    assert.deepEqual(calls, ['expand', ['terminal', { revealIfOpened: true }]]);
    assert.ok(tabs.some(tab => tab.id === 'tab-1'), 'switching preserves the file preview');
    cleanup();
    assert.equal(value, '12px');
    assert.equal(priority, '');
    assert.equal(portal.mount.isConnected, false);
  } finally {
    for (const [name, original] of previous) { if (original === undefined) delete globalThis[name]; else globalThis[name] = original; }
  }
});
