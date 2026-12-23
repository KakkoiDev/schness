import test from 'node:test';
import assert from 'node:assert/strict';
import { initTheme, nextTheme, preferredTheme } from '../src/theme.js';

test('saved theme overrides the device preference', () => {
  assert.equal(preferredTheme('light', true), 'light');
  assert.equal(preferredTheme('dark', false), 'dark');
});

test('device preference is used without a valid saved theme', () => {
  assert.equal(preferredTheme(null, true), 'dark');
  assert.equal(preferredTheme('unknown', false), 'light');
});

test('theme toggle alternates light and dark', () => {
  assert.equal(nextTheme('light'), 'dark');
  assert.equal(nextTheme('dark'), 'light');
});

function fakePage(saved, prefersDark, storage = {}) {
  const attributes = {}, listeners = [];
  const button = {
    textContent: '', addEventListener: (_type, run) => listeners.push(run),
    setAttribute: (name, value) => { attributes[name] = value; }, removeAttribute: (name) => { delete attributes[name]; },
  };
  const meta = { setAttribute: (_name, value) => { meta.content = value; } };
  const root = { dataset: {} };
  const items = { 'schness-theme': saved };
  globalThis.window = { matchMedia: () => ({ matches: prefersDark }) };
  globalThis.document = { documentElement: root, querySelectorAll: () => [button], querySelector: () => meta };
  globalThis.localStorage = { getItem: (key) => items[key] ?? null, setItem: (key, value) => { items[key] = value; }, ...storage };
  return { root, button, meta, attributes, items, click: () => listeners.forEach((run) => run()) };
}

test('the toggle changes the page, the browser chrome and the saved choice together', (t) => {
  t.after(() => { delete globalThis.window; delete globalThis.document; delete globalThis.localStorage; });
  const page = fakePage(null, true);
  initTheme();
  assert.deepEqual([page.root.dataset.theme, page.button.textContent, page.meta.content], ['dark', 'Light', '#0E1512']);
  page.click();
  assert.deepEqual([page.root.dataset.theme, page.button.textContent, page.meta.content], ['light', 'Dark', '#F2EEE4']);
  assert.equal(page.attributes['aria-label'], 'Switch to dark mode');
  assert.equal(page.items['schness-theme'], 'light');
});

test('blocked storage still leaves a working toggle', (t) => {
  t.after(() => { delete globalThis.window; delete globalThis.document; delete globalThis.localStorage; });
  const refuse = () => { throw new Error('denied'); };
  const page = fakePage(null, false, { getItem: refuse, setItem: refuse });
  initTheme();
  page.click();
  assert.equal(page.root.dataset.theme, 'dark');
});
