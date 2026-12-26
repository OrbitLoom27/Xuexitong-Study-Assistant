'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseProgress, parseAnswer, chooseChapter } = require('../xuexitong.user.js');

function response(result, finish = 'stop') {
  return { status: 200, responseText: JSON.stringify({ choices: [{ finish_reason: finish, message: { content: JSON.stringify(result) } }] }) };
}
const question = { type: 'single', labels: ['A', 'B'] };
const good = { recognized: true, question: '1+1=?', options: [{ label: 'A', text: '1' }, { label: 'B', text: '2' }], answers: ['B'], uncertain: false, explanation: '1+1=2' };

test('课程进度只接受平台可验证且有效的任务点数量', () => {
  assert.deepEqual(parseProgress('已完成任务点: 68/138'), { done: 68, total: 138 });
  assert.equal(parseProgress('已完成任务点: 0/0'), null);
  assert.equal(parseProgress('已完成任务点: 3/2'), null);
  assert.equal(parseProgress('课程已结束'), null);
});

test('章节选择不会跳过状态不明的章节', () => {
  const chapters = [{ id: 'one', status: 'complete' }, { id: 'two', status: 'unknown' }, { id: 'three', status: 'pending' }];
  assert.equal(chooseChapter(chapters).id, 'two');
  assert.equal(chooseChapter([{ status: 'complete' }]), null);
  assert.equal(chooseChapter([]), null);
});

test('AI 答案必须与题目和每个选项一致', () => {
  assert.deepEqual(parseAnswer(question, response(good)), { answers: ['B'], explanation: '1+1=2' });
  for (const result of [
    { ...good, recognized: false }, { ...good, uncertain: true },
    { ...good, options: [{ label: 'A', text: '1' }, { label: 'C', text: '2' }] },
    { ...good, options: [{ label: 'A', text: '1' }, { label: 'A', text: '2' }] },
    { ...good, answers: ['C'] }, { ...good, answers: ['A', 'B'] },
    { ...good, question: '' }, { ...good, explanation: '' }
  ]) assert.throws(() => parseAnswer(question, response(result)), /无法对应选项/);
});

test('API 故障、截断及错误响应都必须停止', () => {
  assert.throws(() => parseAnswer(question, { status: 401, responseText: 'test-secret' }), error =>
    /401/.test(error.message) && !error.message.includes('test-secret'));
  assert.throws(() => parseAnswer(question, { status: 200, responseText: 'invalid' }), /有效 JSON/);
  assert.throws(() => parseAnswer(question, response(good, 'length')), /截断/);
  assert.throws(() => parseAnswer(question, {}), /请求失败/);
});
