import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { apply } from '../index.js';

 test('host and client entry points load', async () => {
  assert.equal(typeof apply, 'function');
  apply();
  let registration;
  globalThis.window = { __ModuleLoader__: { load(value) { registration = value; } } };
  try {
    await import('../client.js');
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');
    assert.equal(registration.id, manifest.name);
    assert.ok(patch.includes(`name: '${manifest.name}'`));
    const plugin = registration.factory(name => name === 'react' ? { createElement() {} } : { createPortal() {} });
    assert.deepEqual(plugin.inject, ['slots', 'locale']);
    assert.equal(typeof plugin.apply, 'function');
  } finally {
    delete globalThis.window;
  }
});
