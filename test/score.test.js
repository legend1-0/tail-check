import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreToken, quickScore, tierFor } from '../lib/score.js';

const hoursAgo = (h) => new Date(Date.now() - h * 3.6e6).toISOString();
const pool = (o = {}) => ({
  reserve_in_usd: '300000', pool_created_at: hoursAgo(24 * 200),
  transactions: { h24: { buys: 600, sells: 500, unique_traders: 1200 } },
  price_change_percentage: { h1: '1', h24: '3' }, ...o,
});
const goodInfo = {
  mint_authority: 'no', freeze_authority: 'no', gt_score: 80, developer_holding_percentage: '0.2',
  holders: { count: 50000, distribution_percentage: { top_10: '15' } }, gt_verified: true,
};

test('established, clean token is "Built to last"', () => {
  const r = scoreToken({ info: goodInfo, pools: [pool()], mainPool: { locked_liquidity_percentage: '100' } });
  assert.ok(r.score >= 90, `got ${r.score}`);
  assert.equal(r.tier.key, 'built');
  assert.equal(r.factors.reduce((s, f) => s + f.max, 0), 100);
});

test('dust liquidity caps the score even with clean authorities', () => {
  const r = scoreToken({ info: goodInfo, pools: [pool({ reserve_in_usd: '400' })] });
  assert.ok(r.score <= 20);
  assert.equal(r.tier.key, 'roadkill');
});

test('honeypot is capped at 5', () => {
  const r = scoreToken({ info: { ...goodInfo, is_honeypot: 'yes' }, pools: [pool()] });
  assert.ok(r.score <= 5);
});

test('crash caps the score', () => {
  const r = scoreToken({ info: goodInfo, pools: [pool({ price_change_percentage: { h1: '-70', h24: '-90' } })] });
  assert.ok(r.score <= 25);
});

test('active mint authority is penalised and capped', () => {
  const r = scoreToken({ info: { ...goodInfo, mint_authority: 'yes' }, pools: [pool()] });
  assert.ok(r.score <= 45);
  assert.equal(r.factors.find((f) => f.id === 'mint').points, 0);
});

test('missing data is neutral, not a crash', () => {
  const r = scoreToken({ info: {}, pools: [] });
  assert.ok(r.score >= 0 && r.score <= 100);
});

test('quick score ranks a fresh dust pool below an established one', () => {
  const fresh = quickScore(pool({ reserve_in_usd: '800', pool_created_at: hoursAgo(0.1), transactions: { h24: { buys: 3, sells: 1, unique_traders: 3 } } }));
  const old = quickScore(pool());
  assert.ok(fresh.score < 25 && old.score > 80);
});

test('tiers', () => {
  assert.equal(tierFor(80).key, 'built');
  assert.equal(tierFor(60).key, 'watch');
  assert.equal(tierFor(30).key, 'danger');
  assert.equal(tierFor(3).key, 'roadkill');
});
