'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createVideoFrame({ hidden = false, question = false, deferred = false, prompt = '' } = {}) {
  const source = fs.readFileSync(require.resolve('../xuexitong.user.js'), 'utf8');
  const callbacks = {}, messages = [];
  let tick, plays = 0, pauses = 0, promptClicks = 0, resolvePlay;
  const video = { paused: true, ended: false, muted: false, playbackRate: 2, currentTime: 0,
    readyState: 4, HAVE_FUTURE_DATA: 3,
    async play() {
      plays++;
      if (deferred) await new Promise(resolve => { resolvePlay = resolve; });
      this.paused = false;
    },
    pause() { pauses++; this.paused = true; }
  };
  const submit = { innerText: '提交', getBoundingClientRect() { return { width: 60, height: 20 }; }, getAttribute() { return ''; } };
  const continueButton = {
    ...submit, innerText: prompt,
    click() { promptClicks++; video.paused = false; }
  };
  const document = {
    hidden, body: { innerText: question ? '判断题 请选择答案' : '' },
    querySelector(s) { return s === 'video' ? video : null; },
    querySelectorAll(s) {
      if (question && s === 'button,a,[role=button],.vjs-modal-dialog') return [submit];
      if (prompt && !promptClicks && s === 'button,a,[role=button]') return [continueButton];
      return [];
    }
  };
  const location = { origin: 'https://mooc1.chaoxing.com', hostname: 'mooc1.chaoxing.com', pathname: '/ananas/modules/video/index.html', href: 'https://mooc1.chaoxing.com/ananas/modules/video/index.html' };
  const top = { postMessage(message) { messages.push(message); } };
  const window = { top, location, frameElement: { getAttribute() { return 'video-1'; } }, addEventListener(type, fn) { callbacks[type] = fn; } };
  const context = { window, document, location, URL, setTimeout, clearTimeout, console,
    setInterval(fn) { tick = fn; }, getComputedStyle() { return { display: 'block', visibility: 'visible' }; },
    GM_getTab() {}, GM_saveTab() {}, GM_getValue() {}, GM_setValue() {}, GM_xmlhttpRequest() {}
  };
  vm.runInNewContext(source, context, { timeout: 1000 });
  function state(running, muted = true, targetJobId = 'video-1') {
    callbacks.message({ origin: location.origin, source: top, data: { channel: 'local-study-assistant-bailian-v1', type: 'state', payload: {
      running, runId: 'run', targetJobId, settings: { muted }
    } } });
  }
  function probe() {
    callbacks.message({ origin: location.origin, source: top, data: { channel: 'local-study-assistant-bailian-v1', type: 'check-progress' } });
  }
  function retry(position, runId = 'run') {
    callbacks.message({ origin: location.origin, source: top, data: {
      channel: 'local-study-assistant-bailian-v1', type: 'retry-video', payload: { jobid: 'video-1', runId, position }
    } });
  }
  return { video, messages, state, probe, retry, mediaUpdate: () => callbacks.timeupdate({ target: video }),
    tick: () => tick(), plays: () => plays, pauses: () => pauses,
    promptClicks: () => promptClicks, resolvePlay: () => resolvePlay() };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('视频只在启动后以 1 倍速静音播放，暂停脚本会停止播放', async () => {
  const frame = createVideoFrame();
  frame.tick(); await flush();
  assert.equal(frame.plays(), 0);
  frame.state(true); frame.tick(); await flush();
  assert.equal(frame.video.muted, true);
  assert.equal(frame.video.playbackRate, 1);
  assert.equal(frame.plays(), 1);
  frame.state(false); await flush();
  assert.equal(frame.video.paused, true);
  assert.equal(frame.pauses(), 1);
});

test('可点击明确的继续播放提示，不点击含义不明的提示', async () => {
  const resume = createVideoFrame({ prompt: '继续播放' });
  resume.state(true); resume.tick(); await flush();
  assert.equal(resume.promptClicks(), 1);
  assert.equal(resume.video.paused, false);
  const other = createVideoFrame({ prompt: '我知道了' });
  other.state(true); other.tick(); await flush();
  assert.equal(other.promptClicks(), 0);
});

test('视频进度有变化才上报，切换任务立即暂停旧视频', async () => {
  const frame = createVideoFrame();
  frame.state(true); frame.tick(); await flush();
  frame.tick(); frame.tick(); await flush();
  assert.equal(frame.messages.filter(message => message.type === 'video-playing').length, 1);
  frame.video.currentTime = 2;
  frame.tick(); await flush();
  assert.equal(frame.messages.filter(message => message.type === 'video-playing').length, 2);
  frame.state(true, true, 'video-2');
  assert.equal(frame.video.paused, true);
});

test('脚本接管已播放视频后，暂停仍会停止播放', async () => {
  const frame = createVideoFrame();
  frame.video.paused = false;
  frame.state(true, false); frame.tick(); await flush();
  assert.equal(frame.video.muted, false);
  frame.state(false); await flush();
  assert.equal(frame.video.paused, true);
  assert.equal(frame.pauses(), 1);
});

test('播放轮询延迟时仍接收媒体进度，复核返回当前播放位置', async () => {
  const frame = createVideoFrame();
  frame.state(true); frame.tick(); await flush();
  frame.video.currentTime = 2;
  frame.mediaUpdate(); frame.mediaUpdate();
  assert.deepEqual(frame.messages.filter(message => message.type === 'video-playing').map(message => message.payload.position), [2]);
  frame.probe();
  assert.equal(frame.messages.at(-1).type, 'video-probe');
  assert.equal(frame.messages.at(-1).payload.position, 2);
  assert.equal(frame.messages.at(-1).payload.state, 'playing');
  frame.video.paused = true;
  frame.probe(); await flush();
  assert.equal(frame.messages.at(-1).payload.state, 'paused');
  assert.equal(frame.plays(), 2);
});

test('仅对仍在缓冲的当前视频重试，播放位置保持原样', async () => {
  const frame = createVideoFrame();
  frame.state(true); frame.tick(); await flush();
  frame.video.currentTime = 116.98;
  frame.video.readyState = 2;
  frame.probe();
  assert.equal(frame.messages.at(-1).payload.state, 'buffering');
  frame.retry(116.98, 'old-run');
  frame.retry(116);
  assert.equal(frame.plays(), 1);
  frame.retry(116.98); await flush();
  assert.equal(frame.pauses(), 1);
  assert.equal(frame.plays(), 2);
  assert.equal(frame.video.currentTime, 116.98);
  frame.video.readyState = 4;
  frame.retry(116.98);
  assert.equal(frame.plays(), 2);
});

test('播放请求未完成时暂停，播放返回后仍保持暂停', async () => {
  const frame = createVideoFrame({ deferred: true });
  frame.state(true); frame.tick(); await flush();
  frame.state(false); frame.resolvePlay(); await flush(); await flush();
  assert.equal(frame.video.paused, true);
});

test('切到后台时继续按正常速度播放，手动暂停仍然生效', async () => {
  const frame = createVideoFrame({ hidden: true });
  frame.state(true); frame.tick(); await flush();
  assert.equal(frame.plays(), 1);
  assert.equal(frame.video.playbackRate, 1);
  assert.equal(frame.messages.some(message => message.type === 'stop'), false);
  frame.state(false); await flush();
  assert.equal(frame.video.paused, true);
});

test('出现无法识别的视频题框时停止', async () => {
  const frame = createVideoFrame({ question: true });
  frame.state(true); frame.tick(); await flush();
  assert.equal(frame.plays(), 0);
  assert.ok(frame.messages.some(message => message.type === 'stop'));
});
