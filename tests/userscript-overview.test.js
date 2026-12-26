'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../xuexitong.user.js'), 'utf8');

function runOverview(text, rows = []) {
  const callbacks = {}, messages = [];
  let tick;
  const document = { body: { innerText: text },
    querySelector() { return null; }, querySelectorAll(s) { return s === '.chapter_item' ? rows : []; } };
  const location = { origin: 'https://mooc2-ans.chaoxing.com', hostname: 'mooc2-ans.chaoxing.com', pathname: '/mooc2-ans/mycourse/studentcourse', href: 'https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse' };
  const top = { postMessage(message) { messages.push(message); } };
  const window = { top, location, addEventListener(type, fn) { callbacks[type] = fn; } };
  vm.runInNewContext(source, { window, document, location, URL, setTimeout, clearTimeout, console,
    setInterval(fn) { tick = fn; }, GM_getTab() {}, GM_saveTab() {}, GM_getValue() {}, GM_setValue() {}, GM_xmlhttpRequest() {}
  }, { timeout: 1000 });
  callbacks.message({ origin: location.origin, source: top, data: { channel: 'local-study-assistant-bailian-v1', type: 'state', payload: { running: true, runId: 'run', settings: {} } } });
  tick();
  return messages;
}

test('目录区分分组标题、明确为零和状态不明的章节', () => {
  const makeItem = (id, title, kind) => ({
    id, getAttribute(name) { return name === 'title' ? title : null; },
    querySelector(s) {
      if (s === '.chapter_Thats_bnt') return kind === 'header' ? {} : null;
      if (s === '.catalog_points_yi') {
        const points = { pending: '1', zero: ' 0 ', blank: '', invalid: '—' }[kind];
        return points === undefined ? null : { innerText: points };
      }
      if (s === '.icon_yiwanc') return kind === 'complete' ? {} : null;
      if (s === '.catalog_name') return { innerText: title };
      return null;
    }
  });
  const rows = [makeItem('', '分组标题', 'header'), makeItem('cur1', '已完成章节', 'complete'),
    makeItem('cur2', '零任务章节', 'zero'), makeItem('cur3', '待完成章节', 'pending'),
    makeItem('cur4', '未解锁章节', 'unknown'), makeItem('cur5', '空白任务数', 'blank'),
    makeItem('cur6', '无效任务数', 'invalid')];
  const report = runOverview('已完成任务点: 8/9', rows).find(m => m.type === 'overview');
  assert.ok(report);
  assert.deepEqual(Array.from(report.payload.chapters, c => `${c.id}:${c.status}`),
    ['cur1:complete', 'cur2:no-pending', 'cur3:pending', 'cur4:unknown', 'cur5:unknown', 'cur6:unknown']);
  const zeroProgress = '已完成任务点：0/0\n目录\n新建课程目录';
  const reportsEmpty = rows => runOverview(zeroProgress, rows).some(m => m.type === 'course-empty');
  assert.equal(reportsEmpty(rows.slice(0, 2)), true);
  assert.equal(reportsEmpty(rows.slice(0, 3)), true);
  assert.equal(reportsEmpty(rows.slice(0, 4)), false);
  assert.equal(reportsEmpty([rows[0], rows[1], ...rows.slice(4)]), false);
});

test('0/0、明确的空提示和无章节同时出现时报告空课程', () => {
  assert.ok(runOverview('已完成任务点: 0/0\n目录\n暂无章节内容').some(m => m.type === 'course-empty'));
  for (const text of ['已完成任务点: 0/0\n正在加载', '已完成任务点: 0/2\n暂无章节内容', '暂无章节内容']) {
    assert.equal(runOverview(text).some(m => m.type === 'course-empty'), false);
  }
  const chapter = { id: 'cur1', getAttribute() { return ''; }, querySelector() { return null; } };
  assert.equal(runOverview('已完成任务点: 0/0\n暂无章节内容', [chapter]).some(m => m.type === 'course-empty'), false);
});
