import './helpers/register-ts.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { toAiInputs, emptyAnswers, hasEnoughForDraft, answersFromLegacy, NONE } = await import('../lib/cv/hearing.ts');

test('builds AI inputs only from selected items and the person\'s own text', () => {
  const inputs = toAiInputs({
    ...emptyAnswers,
    category: 'sales',
    actions: ['混雑時に周囲と連携した', '新人に仕事の手順を教えた'],
    scenes: ['混雑していたとき'],
    episode: '夕方にレジ応援を頼みました。',
    values: ['チームで協力すること'],
  });
  assert.equal(inputs.pr_summary, '工夫したこと：混雑時に周囲と連携した、新人に仕事の手順を教えた');
  assert.equal(inputs.episode, '場面：混雑していたとき\n行動：混雑時に周囲と連携した、新人に仕事の手順を教えた\n夕方にレジ応援を頼みました。');
  assert.equal(inputs.policy, 'チームで協力すること');
  assert.equal(inputs.occupation, '販売');
  // 例文は含まれない
  assert.ok(!inputs.episode.includes('返品の方法'));
});

test('"none of these" is never sent, and an empty answer cannot make a draft', () => {
  const answers = { ...emptyAnswers, actions: [NONE], scenes: [NONE] };
  assert.equal(toAiInputs(answers).episode, '');
  assert.equal(hasEnoughForDraft(answers), false);
  assert.equal(hasEnoughForDraft({ ...answers, episode: '自分で書いた内容' }), true);
});

test('carries legacy free-text answers into the free-text fields', () => {
  const answers = answersFromLegacy({ pr_summary: '粘り強さ', episode: 'トラブル対応', policy: '期待を超える', occupation: '営業' });
  assert.equal(answers.actionsOther, '粘り強さ');
  assert.equal(toAiInputs(answers).occupation, '営業');
  assert.ok(toAiInputs(answers).episode.includes('トラブル対応'));
});
