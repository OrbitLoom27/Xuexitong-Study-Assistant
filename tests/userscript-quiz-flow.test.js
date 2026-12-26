'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createQuizFrame({ savedKey = 'test-only-key', image = false, fontsAvailable = true, fontsReady = Promise.resolve(),
  typeCode = '0', optionRows = ['A', 'B'].map((label, index) => ({ label, text: String(index + 1) })) } = {}) {
  const source = fs.readFileSync(require.resolve('../xuexitong.user.js'), 'utf8');
  const callbacks = {}, messages = [], sentRequests = [];
  const answer = { value: '' };
  let clicks = 0, submissions = 0, tick;
  const renderedText = [];
  const title = { innerText: image ? '【单选题】嚟嚦？' : '【单选题】1 + 1 等于多少？', classList: { contains() { return image; } } };
  const choices = optionRows.map(({ label, text, numberText = label, value = label, answerValue = value ?? label,
    rowText = `${numberText}\n${text}`, separateContent = true }) => ({
    innerText: rowText,
    classList: { contains() { return image; } },
    querySelector(s) {
      if (s === '.num_option' && numberText !== null) return { innerText: numberText, getAttribute: () => value };
      if (s === '.after' && separateContent) return { innerText: text };
      return null;
    },
    click() {
      clicks++;
      answer.value = typeCode === '1' && answer.value ? `${answer.value},${answerValue}` : answerValue;
    }
  }));
  const root = {
    getAttribute(name) { return name === 'data' ? '123' : ''; },
    querySelector(s) {
      if (s === '.TiMu') return { getAttribute: () => typeCode };
      if (s === '.fontLabel') return title;
      return null;
    },
    querySelectorAll(s) { return s === 'li[qid][qtype]' ? choices : []; }
  };
  const submit = { click() { submissions++; }, getBoundingClientRect() { return { width: 50, height: 20 }; } };
  const document = {
    body: { innerText: '' },
    fonts: { ready: fontsReady, check() { return fontsAvailable; } },
    createElement() {
      const ctx = { measureText(text) { return { width: text.length * 20 }; }, fillRect() {}, fillText(text) { renderedText.push(text); } };
      return { getContext() { return ctx; }, toDataURL() { return 'data:image/png;base64,FAKE'; } };
    },
    querySelector(s) { if (s === '.singleQuesId') return root; if (s === '.btnSubmit') return submit; return null; },
    querySelectorAll(s) { return s === '.singleQuesId' ? [root] : []; },
    getElementById(id) { return id === 'answer123' ? answer : null; }
  };
  const location = { origin: 'https://mooc1.chaoxing.com', hostname: 'mooc1.chaoxing.com', pathname: '/mooc-ans/work/doHomeWorkNew', href: 'https://mooc1.chaoxing.com/mooc-ans/work/doHomeWorkNew?jobid=work-1' };
  const top = { postMessage(message) { messages.push(message); } };
  const window = { top, location, addEventListener(type, fn) { callbacks[type] = fn; } };
  const context = { window, document, location, URL, setTimeout, clearTimeout, console,
    setInterval(fn) { tick = fn; }, getComputedStyle() { return { display: 'block', visibility: 'visible', fontFamily: 'font-cxsecret' }; },
    GM_getTab() {}, GM_saveTab() {}, GM_getValue(name, fallback) { return name === 'localStudyAssistantDeepSeekKey' ? (savedKey ?? fallback) : fallback; }, GM_setValue() {},
    GM_xmlhttpRequest(request) { sentRequests.push(request); return { abort() {} }; }
  };
  vm.runInNewContext(source, context, { timeout: 1000 });
  function state(running, runId = 'test-run', autoSubmit = false, targetJobId = 'work-1') {
    callbacks.message({ origin: location.origin, source: top, data: { channel: 'local-study-assistant-bailian-v1', type: 'state', payload: {
      running, runId, targetJobId, settings: { ai: true, muted: true, autoSubmit }
    } } });
  }
  function respond(overrides = {}) {
    const result = { recognized: true, uncertain: false, question: title.innerText,
      options: optionRows.map(({ label, text }) => ({ label, text })), answers: ['B'], explanation: '本地测试响应', ...overrides };
    sentRequests[0].onload({ status: 200, responseText: JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] }) });
  }
  return { answer, messages, renderedText, sentRequests, state, tick: () => tick(), respond, clicks: () => clicks, submissions: () => submissions };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('未设置百炼密钥时暂停，不请求模型、不填选项、不提交', async () => {
  const frame = createQuizFrame({ savedKey: null });
  frame.state(true, 'no-key', true);
  frame.tick();
  await flush();
  assert.equal(frame.sentRequests.length, 0);
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.submissions(), 0);
  assert.ok(frame.messages.some(m => m.type === 'stop' && /保存百炼 API Key/.test(m.payload.reason)));
});

test('自动提交关闭时，模拟测验中 AI 只填选项', async () => {
  const frame = createQuizFrame();
  frame.state(true); frame.tick();
  await flush();
  assert.equal(frame.sentRequests.length, 1);
  assert.equal(frame.sentRequests[0].url, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions');
  const body = JSON.parse(frame.sentRequests[0].data);
  assert.equal(body.model, 'deepseek-v4.1-flash');
  assert.equal(body.enable_thinking, false);
  assert.equal(body.response_format.type, 'json_object');
  assert.equal(frame.sentRequests[0].anonymous, true);
  assert.equal(frame.sentRequests[0].headers.Authorization, 'Bearer test-only-key');
  assert.ok(!frame.sentRequests[0].data.includes('test-only-key'));
  frame.respond(); await flush(); await flush();
  assert.equal(frame.answer.value, 'B');
  assert.equal(frame.clicks(), 1);
  assert.equal(frame.submissions(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop'));
});

test('多选题从选项行读取文字并核对多个已选答案', async () => {
  const frame = createQuizFrame({ typeCode: '1', optionRows: [
    { label: 'A', text: '甲', numberText: 'Ａ．', separateContent: false },
    { label: 'B', text: '乙', numberText: null, rowText: 'B、乙', separateContent: false },
    { label: 'C', text: '丙', value: null },
    { label: 'D', text: '丁', numberText: '', rowText: '丁' }
  ] });
  frame.state(true); frame.tick(); await flush();
  assert.equal(frame.sentRequests.length, 1);
  const prompt = JSON.parse(JSON.parse(frame.sentRequests[0].data).messages.at(-1).content);
  assert.equal(prompt.type, 'multiple');
  assert.deepEqual(prompt.options, [
    { label: 'A', text: '甲' }, { label: 'B', text: '乙' }, { label: 'C', text: '丙' }, { label: 'D', text: '丁' }
  ]);
  frame.respond({ answers: ['C', 'A'] }); await flush();
  assert.equal(frame.answer.value, 'C,A');
  assert.equal(frame.submissions(), 0);
});

test('判断题保留编号对应的平台答案值', async () => {
  const frame = createQuizFrame({ typeCode: '3', optionRows: [
    { label: 'A', text: '对', value: 'true' },
    { label: 'B', text: '错', value: 'false', separateContent: false }
  ] });
  frame.state(true); frame.tick(); await flush();
  assert.equal(frame.sentRequests.length, 1);
  frame.respond(); await flush();
  assert.equal(frame.answer.value, 'false');
  assert.equal(frame.submissions(), 0);
});

test('选项缺字时定位题号和选项，且不请求接口或提交', async () => {
  const frame = createQuizFrame({ optionRows: [{ label: 'A', text: '甲' }, { label: 'B', text: '' }] });
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  assert.equal(frame.sentRequests.length, 0);
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.submissions(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop' && /第 1 题：第 2 个选项的文字/.test(message.payload.reason)));
});

test('缺省答案值与平台记录不符时停止提交', async () => {
  const frame = createQuizFrame({ optionRows: [
    { label: 'A', text: '对' }, { label: 'B', text: '错', value: null, answerValue: 'false' }
  ] });
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  frame.respond(); await flush();
  assert.equal(frame.submissions(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop' && /页面校验失败/.test(message.payload.reason)));
});

test('等待 AI 时暂停，返回结果不会填写答案', async () => {
  const frame = createQuizFrame();
  frame.state(true); frame.tick();
  await flush();
  frame.state(false);
  frame.respond(); await flush(); await flush();
  assert.equal(frame.answer.value, '');
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.submissions(), 0);
  assert.equal(frame.messages.some(message => message.type === 'stop'), false);
});

test('等待题目字体时暂停，不再发起 DeepSeek 请求', async () => {
  let loadFonts;
  const fontsReady = new Promise(resolve => { loadFonts = resolve; });
  const frame = createQuizFrame({ image: true, fontsReady });
  frame.state(true); frame.tick(); await flush();
  frame.state(false); loadFonts(); await flush();
  assert.equal(frame.sentRequests.length, 0);
  assert.equal(frame.clicks(), 0);
});

test('切换任务后旧测验结果无法填写或提交', async () => {
  const frame = createQuizFrame();
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  frame.state(true, 'test-run', true, 'work-2');
  frame.respond(); await flush();
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.submissions(), 0);
  assert.equal(frame.messages.some(message => message.type === 'stop'), false);
});

test('DeepSeek 返回的选项与页面不一致时暂停', async () => {
  const frame = createQuizFrame();
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  frame.respond({ options: [{ label: 'A', text: '2' }, { label: 'B', text: '1' }] });
  await flush();
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.submissions(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop' && /与页面不一致/.test(message.payload.reason)));
});

test('DeepSeek 网络失败时暂停，且不填写或提交', async () => {
  const frame = createQuizFrame();
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  frame.sentRequests[0].onerror(); await flush();
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.submissions(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop' && /网络请求失败/.test(message.payload.reason)));
});

test('仅显式开启自动提交时尝试提交', async () => {
  const frame = createQuizFrame();
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  frame.respond(); await flush(); await flush();
  assert.equal(frame.answer.value, 'B');
  assert.equal(frame.submissions(), 1);
});

test('等待 AI 期间关闭自动提交后只填写不提交', async () => {
  const frame = createQuizFrame();
  frame.state(true, 'test-run', true); frame.tick(); await flush();
  frame.state(true, 'test-run', false);
  frame.respond(); await flush(); await flush();
  assert.equal(frame.answer.value, 'B');
  assert.equal(frame.submissions(), 0);
});

test('旧请求返回时不会停止用户已重新启动的新任务', async () => {
  const frame = createQuizFrame();
  frame.state(true); frame.tick(); await flush();
  frame.state(false); frame.state(true, 'new-run');
  frame.respond(); await flush(); await flush();
  assert.equal(frame.clicks(), 0);
  assert.equal(frame.messages.some(message => message.type === 'stop'), false);
  frame.tick(); await flush();
  assert.equal(frame.sentRequests.length, 2);
  frame.sentRequests[1].onerror(); await flush();
});

test('AI 等待期间如用户已填写，脚本不会覆盖', async () => {
  const frame = createQuizFrame();
  frame.state(true); frame.tick(); await flush();
  frame.answer.value = 'A';
  frame.respond(); await flush(); await flush();
  assert.equal(frame.answer.value, 'A');
  assert.equal(frame.clicks(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop'));
});

test('特殊字体题目以图片形式发送而不是发送乱码', async () => {
  const frame = createQuizFrame({ image: true });
  frame.state(true); frame.tick(); await flush(); await flush();
  const body = JSON.parse(frame.sentRequests[0].data);
  assert.equal(body.messages[1].content[1].type, 'image_url');
  assert.equal(body.messages[1].content[1].image_url.url, 'data:image/png;base64,FAKE');
  assert.ok(!frame.sentRequests[0].data.includes('嚟嚦'));
  assert.ok(frame.renderedText.some(text => text.includes('嚟嚦')));
  frame.sentRequests[0].onerror(); await flush();
});

test('特殊字体尚未加载时停止且不调用 AI', async () => {
  const frame = createQuizFrame({ image: true, fontsAvailable: false });
  frame.state(true); frame.tick(); await flush(); await flush();
  assert.equal(frame.sentRequests.length, 0);
  assert.ok(frame.messages.some(message => message.type === 'stop'));
});
