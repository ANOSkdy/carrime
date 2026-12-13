import './helpers/register-ts.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { elementaryEntryYear, suggestEducation, educationStatusOf, degreeForStatus } = await import('../lib/resume/education-suggest.ts');

test('elementary entry follows the April 2 school-year boundary', () => {
  assert.equal(elementaryEntryYear({ year: 1999, month: 6, day: 15 }), 2006);
  assert.equal(elementaryEntryYear({ year: 2000, month: 4, day: 1 }), 2006);
  assert.equal(elementaryEntryYear({ year: 2000, month: 4, day: 2 }), 2007);
  assert.equal(elementaryEntryYear({ year: 2000, month: 1, day: 10 }), 2006);
  assert.equal(elementaryEntryYear({ year: undefined, month: 1, day: 1 }), null);
});

test('suggests entry and graduation by school type', () => {
  const dob = { year: 1999, month: 6, day: 15 };
  assert.deepEqual(suggestEducation('high', dob), { start_year: 2015, start_month: 4, end_year: 2018, end_month: 3 });
  assert.deepEqual(suggestEducation('university', dob), { start_year: 2018, start_month: 4, end_year: 2022, end_month: 3 });
  assert.deepEqual(suggestEducation('technical_college', dob), { start_year: 2015, start_month: 4, end_year: 2020, end_month: 3 });
});

test('prefers the previous school end over the birth-date estimate', () => {
  const dob = { year: 1999, month: 6, day: 15 };
  // 1年浪人して大学へ
  assert.equal(suggestEducation('university', dob, { end_year: 2018, end_month: 3 }).start_year, 2018);
  assert.equal(suggestEducation('university', dob, { end_year: 2018, end_month: 9 }).start_year, 2019);
});

test('returns null without enough information', () => {
  assert.equal(suggestEducation('high', {}), null);
});

test('reads status from the degree marks and legacy is_current', () => {
  assert.equal(educationStatusOf({ is_current: false, degree: null }), 'graduated');
  assert.equal(educationStatusOf({ is_current: false, degree: '経済学士' }), 'graduated');
  assert.equal(educationStatusOf({ is_current: false, degree: '卒業見込み' }), 'enrolled');
  assert.equal(educationStatusOf({ is_current: true, degree: null }), 'enrolled');
  assert.equal(educationStatusOf({ is_current: false, degree: '中途退学' }), 'withdrawn');
  assert.equal(degreeForStatus('graduated'), undefined);
  assert.equal(degreeForStatus('enrolled'), '卒業見込み');
});
