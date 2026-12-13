import './helpers/register-ts.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { composeDescription, parseDescription, guessCategory } = await import('../lib/resume/work-tasks.ts');

test('saves selected tasks and free text, and nothing that was not selected', () => {
  const text = composeDescription(['接客販売', 'レジ対応'], '返品の手順を新人に説明しました。');
  assert.equal(text, '・接客販売\n・レジ対応\n返品の手順を新人に説明しました。');
  assert.equal(composeDescription([], '  '), '');
  assert.equal(composeDescription(['品出し'], ''), '・品出し');
});

test('round-trips selected tasks and keeps unknown lines as free text', () => {
  const parsed = parseDescription('・接客販売\n・自分で書いた業務\n・新人教育\n補足です');
  assert.deepEqual(parsed.tasks, ['接客販売', '新人教育']);
  assert.equal(parsed.freeText, '・自分で書いた業務\n補足です');
});

test('treats legacy free-form descriptions as free text', () => {
  assert.deepEqual(parseDescription('法人営業を担当。新規開拓を中心に...'), { tasks: [], freeText: '法人営業を担当。新規開拓を中心に...' });
  assert.deepEqual(parseDescription(null), { tasks: [], freeText: '' });
});

test('guesses the category from selected tasks', () => {
  assert.equal(guessCategory(['接客販売', '品出し']), 'sales');
  assert.equal(guessCategory(['データ入力']), 'office');
  assert.equal(guessCategory([]), null);
});
