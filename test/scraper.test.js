import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchUrl, isValidDate, snowflakeToDate } from '../src/scraper.js';

test('snowflakeToDate decodes exact timestamp from X tweet_id', () => {
  const date = snowflakeToDate('2110049593945883117');
  assert.equal(date.toISOString().slice(0, 10), '2026-10-13');
});

test('isValidDate validates YYYY-MM-DD calendar dates', () => {
  assert.equal(isValidDate('2026-01-31'), true);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('31-01-2026'), false);
});

test('buildSearchUrl creates Twitter Advanced Search URL with inclusive end date', () => {
  const url = buildSearchUrl({
    keyword: 'kecerdasan buatan',
    startDate: '2026-01-01',
    endDate: '2026-01-31',
    lang: 'id',
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://x.com');
  assert.equal(parsed.pathname, '/search');
  assert.equal(
    parsed.searchParams.get('q'),
    'kecerdasan buatan since:2026-01-01 until:2026-02-01 lang:id'
  );
  assert.equal(parsed.searchParams.get('f'), 'live');
});
