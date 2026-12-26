'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const TAB_KEY = 'localStudyAssistantBailian';

function createTopPage({ overview = false, landing = false, directoryOpen = false, confirmText = '', previous } = {}) {
  const source = fs.readFileSync(require.resolve('../xuexitong.user.js'), 'utf8');
  const tabStore = previous ? { [TAB_KEY]: { ...previous } } : {};
  const callbacks = {};
  const frameMessages = [];
  let now = 1000, tick, chapterClicks = 0, directoryClicks = 0, confirmations = 0;
  const nodes = Object.fromEntries(['status', 'start', 'muted', 'ai', 'autoSubmit', 'autoLogin', 'context', 'log', 'locateBook', 'apiKey', 'saveKey', 'testKey', 'apiStatus'].map(id => [id, {
    textContent: '', value: '', checked: false, handlers: {},
    addEventListener(name, fn) { this.handlers[name] = fn; }
  }]));
  const shadow = { innerHTML: '', querySelector(s) { return nodes[s.slice(1)]; }, getElementById(id) { return nodes[id]; } };
  const tabs = [0, 1].map(index => ({
    active: index === 0,
    classList: { contains(name) { return name === 'active' && tabs[index].active; } },
    click() { for (const tab of tabs) tab.active = false; this.active = true; }
  }));
  const location = { origin: 'https://mooc1.chaoxing.com', hostname: 'mooc1.chaoxing.com', pathname: '/mycourse/studentstudy', href: 'https://mooc1.chaoxing.com/mycourse/studentstudy?chapterId=123&courseId=456&clazzid=789', assign() {} };
  const chapter = {
    id: 'cur123',
    getAttribute: () => '未完成章节',
    querySelector(s) { return s === '.catalog_points_yi' ? { innerText: '1' } : null; },
    classList: { contains: name => name === 'chapter_item' },
    click() { chapterClicks++; }
  };
  if (overview) {
    location.pathname = '/mycourse/studentcourse';
    location.href = location.origin + location.pathname + '?courseId=456&clazzid=789';
  }
  if (landing) {
    location.pathname = '/mooc2-ans/mycourse/stu';
    location.href = location.origin + location.pathname + '?courseid=456&clazzid=789';
  }
  const directoryLink = {
    getBoundingClientRect() { return { width: 80, height: 32 }; },
    click() { directoryClicks++; }
  };
  const courseFrame = {
    getAttribute(name) {
      if (name !== 'src') return null;
      return directoryOpen ? 'https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse' :
        'https://mobilelearn.chaoxing.com/page/active/stuActiveList';
    }
  };
  const confirmButton = { innerText: '提交', getBoundingClientRect() { return { width: 80, height: 32 }; },
    click() { confirmations++; } };
  const dialog = { innerText: confirmText, getBoundingClientRect() { return { width: 300, height: 160 }; },
    querySelectorAll() { return [confirmButton]; } };
  const document = {
    body: { appendChild() {}, innerText: overview ? '已完成任务点：0/1' : '' },
    createElement() { return { style: {}, attachShadow() { return shadow; } }; },
    querySelector() { return null; },
    querySelectorAll(s) {
      if (confirmText && s === '#workpop,[role=dialog],.layui-layer-dialog,.dialog,.popDiv') return [dialog];
      if (landing && s === '#boxscrollleft a[title="章节"]') return [directoryLink];
      if (overview && s === '.chapter_item') return [chapter];
      return s === 'li[id^=dct]' ? tabs : [];
    },
    getElementById(id) {
      if (landing && id === 'frame_content-hd') return courseFrame;
      return overview && id === chapter.id ? chapter : null;
    }
  };
  const window = { location, addEventListener(type, fn) { callbacks[type] = fn; }, postMessage() {} };
  window.top = window;
  const context = {
    window, document, location, URL,
    GM_getTab(cb) { cb(tabStore); }, GM_saveTab(tab, cb) { Object.assign(tabStore, tab); cb(); },
    GM_getValue(_key, fallback) { return fallback; }, GM_setValue() {}, GM_xmlhttpRequest() {},
    setInterval(fn) { tick = fn; }, setTimeout, clearTimeout, console,
    Date: class extends Date { static now() { return now; } }, getComputedStyle() { return { display: 'block', visibility: 'visible' }; }
  };
  vm.runInNewContext(source, context, { timeout: 1000 });
  const send = (type, payload) => callbacks.message({
    origin: location.origin, source: { postMessage(message) { frameMessages.push(message); } },
    data: { channel: 'local-study-assistant-bailian-v1', type, payload: { runId: tabStore.localStudyAssistantBailian?.runId, ...payload } }
  });
  return { tabStore, nodes, tabs, send, frameMessages, chapterClicks: () => chapterClicks,
    directoryClicks: () => directoryClicks, confirmations: () => confirmations, advance(ms) { now += ms; tick(); } };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('只有手动启动后才处理任务，暂停会清除目标任务', async () => {
  const page = createTopPage();
  await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian, undefined);
  assert.equal(page.nodes.muted.checked, true);
  assert.equal(page.nodes.autoSubmit.checked, true);
  await page.nodes.start.handlers.click();
  await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, true);
  page.send('card-pending', { cardNum: 0, jobid: 'video-1', kind: 'video' });
  await flush(); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.targetJobId, 'video-1');
  await page.nodes.start.handlers.click();
  await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
  assert.equal(page.tabStore.localStudyAssistantBailian.targetJobId, '');
});

test('过期内容页的任务状态不能推进新页', async () => {
  const page = createTopPage();
  await flush();
  await page.nodes.start.handlers.click();
  page.send('card-complete', { cardNum: 0 });
  await flush(); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.cardIndex, 1);
  page.send('card-complete', { cardNum: 0 });
  await flush(); await flush();
  assert.equal(page.tabs[1].active, true);
  page.send('card-complete', { cardNum: 0 });
  await flush(); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.cardIndex, 1);
});

test('没有可识别的平台状态时自动暂停', async () => {
  const page = createTopPage();
  await flush(); await page.nodes.start.handlers.click();
  page.advance(31000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
  assert.match(page.nodes.status.textContent, /等待平台状态超时/);
});

test('课程目录本身位于顶层时进入未完成章节，页面不变时暂停', async () => {
  const page = createTopPage({ overview: true });
  await flush(); await page.nodes.start.handlers.click(); await flush();
  assert.equal(page.chapterClicks(), 1);
  page.advance(29000); await flush();
  assert.equal(page.chapterClicks(), 1);
  page.advance(2000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
});

test('目录仍显示未完成时只重进一次，之后仍未完成则暂停', async () => {
  const previous = { running: true, runId: 'returning', lastProcessedChapter: 'cur123' };
  const returned = createTopPage({ overview: true, previous });
  await flush();
  assert.match(returned.nodes.status.textContent, /等待平台更新章节任务状态/);
  returned.advance(4000); await flush();
  assert.equal(returned.chapterClicks(), 0);
  returned.advance(2000); await flush();
  assert.equal(returned.chapterClicks(), 1);
  assert.match(returned.nodes.status.textContent, /重新检查章节/);
  returned.advance(2000); await flush();
  assert.equal(returned.chapterClicks(), 1);

  const checkedAgain = createTopPage({ overview: true, previous: returned.tabStore[TAB_KEY] });
  await flush();
  checkedAgain.advance(6000); await flush();
  assert.equal(checkedAgain.chapterClicks(), 0);
  checkedAgain.advance(25000); await flush();
  assert.equal(checkedAgain.tabStore[TAB_KEY].running, false);
  assert.match(checkedAgain.nodes.status.textContent, /剩 1 个任务点/);
});

test('从旧版暂停状态手动继续时重新检查未完成章节', async () => {
  const page = createTopPage({ overview: true, previous: { running: false, lastProcessedChapter: 'cur123' } });
  await flush();
  await page.nodes.start.handlers.click(); await flush();
  assert.equal(page.chapterClicks(), 1);
});

test('进入默认展示任务列表的课程后，启动时只打开一次章节目录', async () => {
  const page = createTopPage({ landing: true });
  await flush();
  assert.equal(page.directoryClicks(), 0);
  await page.nodes.start.handlers.click();
  assert.equal(page.directoryClicks(), 1);
  page.advance(2000); page.advance(2000);
  assert.equal(page.directoryClicks(), 1);
});

test('已打开的课程章节目录不会被重新加载', async () => {
  const page = createTopPage({ landing: true, directoryOpen: true });
  await flush(); await page.nodes.start.handlers.click();
  assert.equal(page.directoryClicks(), 0);
});

test('正在播放的视频可超过页面等待时限，播放卡住后暂停', async () => {
  const page = createTopPage();
  await flush(); await page.nodes.start.handlers.click();
  const target = { cardNum: 0, jobid: 'video-1', kind: 'video' };
  page.send('card-pending', target); await flush();
  page.advance(29000);
  page.send('video-playing', { jobid: target.jobid, position: 2 }); await flush();
  page.advance(29000);
  assert.equal(page.tabStore.localStudyAssistantBailian.running, true);
  page.send('card-pending', target); await flush();
  page.send('video-playing', { jobid: 'old-video', position: 99 }); await flush();
  page.advance(2000); await flush();
  page.advance(6000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
  assert.match(page.nodes.status.textContent, /视频播放进度长时间未变化/);
});

test('等待 DeepSeek 时允许接口等待时限，超时仍会暂停', async () => {
  const page = createTopPage();
  await flush(); await page.nodes.start.handlers.click();
  const target = { cardNum: 0, jobid: 'work-1', kind: 'quiz' };
  page.send('card-pending', target); await flush();
  page.send('quiz-request', { jobid: target.jobid, text: '正在识别章节测验' }); await flush();
  page.advance(31000);
  page.send('card-pending', target); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, true);
  assert.match(page.nodes.status.textContent, /正在识别/);
  page.advance(65000); await flush();
  page.advance(6000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
  assert.match(page.nodes.status.textContent, /等待 DeepSeek 返回超时/);
});

test('后台计时延后时先复核实际进度，有新进度即可继续', async () => {
  const page = createTopPage();
  await flush(); await page.nodes.start.handlers.click();
  page.send('card-pending', { cardNum: 0, jobid: 'video-1', kind: 'video' }); await flush();
  page.advance(65000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, true);
  page.send('video-probe', { jobid: 'video-1', position: 12, state: 'playing' }); await flush();
  page.advance(2000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, true);
});

test('复核收到相同进度时停止，并标明播放器暂停', async () => {
  const page = createTopPage();
  await flush(); await page.nodes.start.handlers.click();
  page.send('card-pending', { cardNum: 0, jobid: 'video-1', kind: 'video' }); await flush();
  page.send('video-playing', { jobid: 'video-1', position: 2 });
  page.advance(31000);
  page.send('video-probe', { jobid: 'video-1', position: 14, state: 'playing', runId: 'old-run' });
  page.send('video-probe', { jobid: 'video-1', position: 2, state: 'playing' });
  page.send('video-probe', { jobid: 'video-1', position: 2, state: 'paused' });
  page.advance(5000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
  assert.match(page.nodes.status.textContent, /播放器已暂停/);
});

test('缓冲卡顿时原位置重试一次，恢复进度后允许下一次卡顿重试', async () => {
  const page = createTopPage();
  await flush(); await page.nodes.start.handlers.click();
  const jobid = 'video-1';
  const retryCount = () => page.frameMessages.filter(message => message.type === 'retry-video').length;
  page.send('card-pending', { cardNum: 0, jobid, kind: 'video' }); await flush();
  page.send('video-playing', { jobid, position: 116.98 });
  page.advance(31000);
  page.send('video-probe', { jobid, position: 116.98, state: 'buffering' });
  assert.equal(retryCount(), 1);
  assert.match(page.nodes.status.textContent, /尝试从当前位置恢复播放/);
  page.advance(6000); await flush();
  assert.equal(page.tabStore.localStudyAssistantBailian.running, true);
  page.send('video-playing', { jobid, position: 116.98 });
  page.send('video-playing', { jobid, position: 120 });
  assert.match(page.nodes.status.textContent, /正在播放视频/);
  page.advance(31000);
  page.send('video-probe', { jobid, position: 120, state: 'buffering' });
  assert.equal(retryCount(), 2);
  page.send('video-playing', { jobid, position: 120 });
  page.advance(31000);
  page.send('video-probe', { jobid, position: 120, state: 'buffering' });
  page.advance(5000); await flush();
  assert.equal(retryCount(), 2);
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
  assert.match(page.nodes.status.textContent, /播放器正在缓冲/);
});

test('章节测验可在顶层 workpop 中确认提交，且只确认一次', async () => {
  const page = createTopPage({ confirmText: '确认提交？\n提交\n取消' });
  await flush(); await page.nodes.start.handlers.click();
  page.send('card-pending', { cardNum: 0, jobid: 'work-1', kind: 'quiz' }); await flush();
  page.send('quiz-submitted', { jobid: 'work-1' }); await flush();
  page.advance(2000); await flush();
  page.advance(2000); await flush();
  assert.equal(page.confirmations(), 1);
});

test('平台提示未答完时暂停并保留提交确认框', async () => {
  const page = createTopPage({ confirmText: '您还有未做完的题目，确认提交吗？' });
  await flush(); await page.nodes.start.handlers.click();
  page.send('card-pending', { cardNum: 0, jobid: 'work-1', kind: 'quiz' }); await flush();
  page.send('quiz-submitted', { jobid: 'work-1' }); await flush();
  page.advance(2000); await flush();
  assert.equal(page.confirmations(), 0);
  assert.equal(page.tabStore.localStudyAssistantBailian.running, false);
});

test('关闭自动提交后不会点击顶层确认按钮', async () => {
  const page = createTopPage({ confirmText: '确认提交？' });
  await flush(); await page.nodes.start.handlers.click();
  page.send('card-pending', { cardNum: 0, jobid: 'work-1', kind: 'quiz' }); await flush();
  page.send('quiz-submitted', { jobid: 'work-1' }); await flush();
  page.nodes.autoSubmit.checked = false;
  page.nodes.autoSubmit.handlers.change();
  page.advance(2000); await flush();
  assert.equal(page.confirmations(), 0);
});
