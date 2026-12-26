'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../xuexitong.user.js'), 'utf8');

async function openPage(href, { failReplace = false, settings = {}, saved = {} } = {}) {
  const url = new URL(href), events = {};
  let preferences = { ...settings };
  const nodes = Object.fromEntries(['status', 'start', 'muted', 'ai', 'autoSubmit', 'autoLogin', 'context', 'log', 'locateBook', 'apiKey', 'saveKey', 'testKey', 'apiStatus'].map(id => [id, {
    textContent: '', value: '', checked: false, addEventListener(name, fn) { events[`${id}:${name}`] = fn; }
  }]));
  const shadow = { innerHTML: '', querySelector(s) { return nodes[s.slice(1)]; }, getElementById(id) { return nodes[id]; } };
  const document = { body: { appendChild() {}, innerText: '' },
    createElement() { return { style: {}, attachShadow() { return shadow; } }; },
    querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; } };
  const location = { href, origin: url.origin, hostname: url.hostname, pathname: url.pathname, assign() {} };
  let replaced = '';
  const history = { state: null, replaceState(_state, _title, next) { if (failReplace) throw Error('failed'); replaced = next; } };
  const window = { location, addEventListener() {}, postMessage() {} }; window.top = window;
  vm.runInNewContext(source, { window, document, location, history, URL, setTimeout, clearTimeout, console,
    setInterval() {}, GM_getTab(cb) { cb(saved); }, GM_saveTab(tab, cb) { Object.assign(saved, tab); cb(); },
    GM_getValue() { return preferences; }, GM_setValue(_key, value) { preferences = { ...value }; }, GM_xmlhttpRequest() {}
  }, { timeout: 1000 });
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  return { saved, nodes, replaced, events, preferences: () => preferences };
}

test('启动器标记只在个人空间触发启动并从地址栏移除', async () => {
  const page = await openPage('https://i.chaoxing.com/base?ws=1&cx_assistant_start=1');
  assert.equal(page.saved.localStudyAssistantBailian.running, true);
  assert.equal(page.nodes.muted.checked, true);
  assert.equal(page.nodes.autoSubmit.checked, true);
  assert.equal(page.replaced, 'https://i.chaoxing.com/base?ws=1');
});

test('普通访问和其他地址不会触发自动启动', async () => {
  for (const url of ['https://i.chaoxing.com/base?ws=1', 'https://mooc1.chaoxing.com/mycourse/studentstudy?cx_assistant_start=1']) {
    const page = await openPage(url);
    assert.equal(page.saved.localStudyAssistantBailian, undefined);
    assert.equal(page.nodes.start.textContent, '开始 / 继续');
  }
});

test('不能清除启动标记时不会自动开始', async () => {
  const page = await openPage('https://i.chaoxing.com/base?cx_assistant_start=1', { failReplace: true });
  assert.equal(page.saved.localStudyAssistantBailian, undefined);
  assert.match(page.nodes.status.textContent, /手动点击开始/);
});

test('旧版保存的全局设置不会覆盖自动提交的新默认值', async () => {
  const page = await openPage('https://i.chaoxing.com/base', {
    settings: { autoSubmit: false, muted: false },
    saved: { localStudyAssistantBailian: { settings: { autoSubmit: false } } }
  });
  assert.equal(page.nodes.autoSubmit.checked, true);
  assert.equal(page.nodes.muted.checked, false);
});

test('手动关闭自动提交只在本标签页内保留，双击启动时开启', async () => {
  const base = 'https://i.chaoxing.com/base';
  const page = await openPage(base);
  page.nodes.autoSubmit.checked = false;
  page.events['autoSubmit:change']();
  page.nodes.muted.checked = false;
  page.events['muted:change']();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.preferences().autoSubmit, undefined);
  const reopened = await openPage(base, { settings: page.preferences(), saved: page.saved });
  assert.equal(reopened.nodes.autoSubmit.checked, false);
  const newTab = await openPage(base, { settings: page.preferences() });
  assert.equal(newTab.nodes.autoSubmit.checked, true);
  const launcher = await openPage(base + '?cx_assistant_start=1', { saved: page.saved });
  assert.equal(launcher.nodes.autoSubmit.checked, true);
});
