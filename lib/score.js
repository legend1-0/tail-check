// Tail Check survival score: a transparent, explainable 0–100 score for a
// long-tail Solana token, built only from CoinGecko onchain data.
// Every point is traceable to one factor, so users can see *why*.

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const TIERS = [
  { min: 75, key: 'built', label: 'Built to last', blurb: 'Deep liquidity, clean authorities and a real crowd. Rare for the long tail.' },
  { min: 50, key: 'watch', label: 'Watch closely', blurb: 'Some solid signs, but one or two things could go wrong fast.' },
  { min: 25, key: 'danger', label: 'Living dangerously', blurb: 'Thin, young or concentrated. Most tokens like this do not survive the week.' },
  { min: 0, key: 'roadkill', label: 'Likely roadkill', blurb: 'The data says this one is fragile. Treat any money here as already gone.' },
];
export const tierFor = (score) => TIERS.find((t) => score >= t.min);

const fmtUsd = (v) => {
  if (v === null || !isFinite(v)) return 'n/a';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
};
export const fmtAge = (hours) => {
  if (hours === null || !isFinite(hours)) return 'unknown';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  if (hours < 24 * 60) return `${Math.round(hours / 24)} days`;
  return `${Math.round(hours / 24 / 30)} months`;
};

function factor(id, label, points, max, status, detail) {
  return { id, label, points: Math.round(points * 10) / 10, max, status, detail };
}

/**
 * Full score from token info + pools.
 * @param {object} p
 * @param {object} p.info      attributes of /tokens/{mint}/info
 * @param {object[]} p.pools   attributes of the token's top pools
 * @param {object|null} p.mainPool attributes of /pools/{addr} (has locked_liquidity_percentage)
 */
export function scoreToken({ info = {}, pools = [], mainPool = null }) {
  const factors = [];
  const now = Date.now();

  // 1. Liquidity depth (20)
  const liq = pools.reduce((s, p) => s + (num(p.reserve_in_usd) || 0), 0);
  let liqPts = liq >= 250_000 ? 20 : liq >= 100_000 ? 17 : liq >= 25_000 ? 13 : liq >= 5_000 ? 8 : liq >= 1_000 ? 3 : 0;
  factors.push(factor('liquidity', 'Liquidity depth', liqPts, 20,
    liqPts >= 13 ? 'good' : liqPts >= 8 ? 'warn' : 'bad',
    `${fmtUsd(liq)} across ${pools.length} pool${pools.length === 1 ? '' : 's'}. ${liq < 5_000 ? 'One sell can move the price a lot.' : liq < 25_000 ? 'Medium-size orders will feel slippage.' : 'Enough depth to get in and out.'}`));

  // 2. Age (10)
  const created = pools.map((p) => Date.parse(p.pool_created_at)).filter((t) => isFinite(t));
  const ageH = created.length ? (now - Math.min(...created)) / 3.6e6 : null;
  const agePts = ageH === null ? 2 : ageH >= 24 * 30 ? 10 : ageH >= 24 * 7 ? 8 : ageH >= 24 ? 5 : ageH >= 6 ? 3 : ageH >= 1 ? 1 : 0;
  factors.push(factor('age', 'Time alive', agePts, 10, agePts >= 8 ? 'good' : agePts >= 3 ? 'warn' : 'bad',
    `First pool opened ${fmtAge(ageH)} ago. ${ageH !== null && ageH < 24 ? 'Most rugs happen inside the first day.' : ageH !== null && ageH < 24 * 7 ? 'Past day one, still early.' : 'It has survived longer than most.'}`));

  // 3. Mint authority (12)
  const mint = info.mint_authority;
  const mintPts = mint === 'no' ? 12 : mint === 'yes' ? 0 : 5;
  factors.push(factor('mint', 'Mint authority', mintPts, 12, mint === 'no' ? 'good' : mint === 'yes' ? 'bad' : 'unknown',
    mint === 'no' ? 'Revoked: nobody can print more supply.' : mint === 'yes' ? 'Active: the creator can mint new tokens and dilute holders.' : 'Unknown.'));

  // 4. Freeze authority (8)
  const frz = info.freeze_authority;
  const frzPts = frz === 'no' ? 8 : frz === 'yes' ? 0 : 3;
  factors.push(factor('freeze', 'Freeze authority', frzPts, 8, frz === 'no' ? 'good' : frz === 'yes' ? 'bad' : 'unknown',
    frz === 'no' ? 'Revoked: your tokens cannot be frozen.' : frz === 'yes' ? 'Active: the creator can freeze wallets so they cannot sell.' : 'Unknown.'));

  // 5. Holder concentration (15)
  const top10 = num(info.holders?.distribution_percentage?.top_10);
  let concPts, concStatus, concDetail;
  if (top10 === null) { concPts = 5; concStatus = 'unknown'; concDetail = 'Holder distribution not indexed yet (common for very new tokens).'; }
  else {
    concPts = top10 <= 20 ? 15 : top10 <= 35 ? 11 : top10 <= 50 ? 6 : top10 <= 70 ? 2 : 0;
    concStatus = concPts >= 11 ? 'good' : concPts >= 6 ? 'warn' : 'bad';
    concDetail = `Top 10 wallets hold ${top10.toFixed(1)}% of supply. ${top10 > 50 ? 'A few wallets can crash it at will.' : top10 > 35 ? 'Fairly concentrated.' : 'Well spread out.'}`;
  }
  factors.push(factor('concentration', 'Holder spread', concPts, 15, concStatus, concDetail));

  // 6. Holder count (8)
  const holders = num(info.holders?.count);
  const hcPts = holders === null ? 3 : holders >= 10_000 ? 8 : holders >= 2_000 ? 6 : holders >= 500 ? 4 : holders >= 100 ? 2 : 0;
  factors.push(factor('holders', 'Holder count', hcPts, 8, holders === null ? 'unknown' : hcPts >= 6 ? 'good' : hcPts >= 4 ? 'warn' : 'bad',
    holders === null ? 'Holder count not indexed yet.' : `${holders.toLocaleString('en-US')} holders.`));

  // 7. Developer holding (7)
  const dev = num(info.developer_holding_percentage);
  const devPts = dev === null ? 3 : dev <= 1 ? 7 : dev <= 5 ? 4 : dev <= 15 ? 1 : 0;
  factors.push(factor('dev', 'Developer bag', devPts, 7, dev === null ? 'unknown' : devPts >= 7 ? 'good' : devPts >= 4 ? 'warn' : 'bad',
    dev === null ? 'Developer wallet not identified.' : `Creator wallet holds ${dev.toFixed(2)}% of supply.${dev > 5 ? ' That is a loaded gun.' : ''}`));

  // 8. Trading health (10)
  const main = pools[0] || {};
  const tx = main.transactions?.h24 || {};
  const buys = num(tx.buys) || 0, sells = num(tx.sells) || 0;
  const traders = num(tx.unique_traders) ?? ((num(tx.buyers) || 0) + (num(tx.sellers) || 0));
  const ratio = sells ? buys / sells : buys ? 99 : 0;
  let tradePts = traders >= 1000 ? 6 : traders >= 250 ? 4.5 : traders >= 50 ? 3 : traders >= 10 ? 1 : 0;
  tradePts += ratio >= 0.6 && ratio <= 2.5 ? 4 : buys + sells > 0 ? 1 : 0;
  factors.push(factor('trading', 'Trading health', tradePts, 10, tradePts >= 7 ? 'good' : tradePts >= 4 ? 'warn' : 'bad',
    `${traders} unique traders in 24h, ${buys} buys / ${sells} sells.${ratio > 2.5 && buys + sells > 20 ? ' One-sided buying can mean bots pumping it.' : ratio < 0.6 && buys + sells > 0 ? ' Sellers are heading for the exit.' : ''}`));

  // 9. Liquidity lock / curve (5)
  const lp = info.launchpad_details;
  const locked = num(mainPool?.locked_liquidity_percentage);
  let lockPts, lockStatus, lockDetail;
  if (lp && lp.completed === false) {
    lockPts = 3; lockStatus = 'warn';
    lockDetail = `Still on a launchpad bonding curve${num(lp.graduation_percentage) !== null && num(lp.graduation_percentage) >= 0 ? ` (${num(lp.graduation_percentage).toFixed(0)}% to graduation)` : ''}. No LP to pull yet, but no real pool either.`;
  } else if (locked === null) {
    lockPts = 1; lockStatus = 'unknown'; lockDetail = 'Locked or burned liquidity not reported.';
  } else {
    lockPts = locked >= 90 ? 5 : locked >= 50 ? 3 : locked > 0 ? 1 : 0;
    lockStatus = lockPts >= 5 ? 'good' : lockPts >= 3 ? 'warn' : 'bad';
    lockDetail = `${locked.toFixed(0)}% of pool liquidity is locked or burned.${locked < 50 ? ' The rest can be pulled.' : ''}`;
  }
  factors.push(factor('lock', 'Liquidity lock', lockPts, 5, lockStatus, lockDetail));

  // 10. GT Score (5): CoinGecko's own pool-quality score
  const gt = num(info.gt_score);
  const gtPts = gt === null ? 1.5 : clamp(gt / 20, 0, 5);
  factors.push(factor('gt', 'GT Score', gtPts, 5, gt === null ? 'unknown' : gt >= 60 ? 'good' : gt >= 35 ? 'warn' : 'bad',
    gt === null ? 'No GT Score yet.' : `CoinGecko GeckoTerminal score: ${gt.toFixed(0)}/100.`));

  let score = Math.round(factors.reduce((s, f) => s + f.points, 0));
  const flags = [];
  if (info.is_honeypot === 'yes') {
    score = Math.min(score, 5);
    flags.push({ level: 'bad', text: 'Flagged as a honeypot: you may not be able to sell.' });
  }
  // Hard caps: a single fatal signal outweighs good scores elsewhere.
  const h24 = num(main.price_change_percentage?.h24), h1 = num(main.price_change_percentage?.h1);
  const cap = (limit, text) => {
    const hit = score > limit;
    if (hit) score = limit;
    flags.push({ level: 'bad', text: hit ? `${text}: score capped at ${limit}` : `${text}.` });
  };
  if (liq < 1_000) cap(20, 'Under $1K of liquidity');
  if ((h24 !== null && h24 <= -80) || (h1 !== null && h1 <= -60)) cap(25, `Crashed ${Math.round(Math.min(h24 ?? 0, h1 ?? 0))}% recently`);
  if (ageH !== null && ageH < 1) cap(40, 'Less than an hour old');
  if (mint === 'yes') cap(45, 'Mint authority still active');

  if (frz === 'yes') flags.push({ level: 'bad', text: 'Freeze authority is still active.' });
  if (dev !== null && dev > 15) flags.push({ level: 'bad', text: `Creator holds ${dev.toFixed(0)}% of supply.` });
  if (info.gt_verified) flags.push({ level: 'good', text: 'Verified on GeckoTerminal.' });
  if (info.coingecko_coin_id) flags.push({ level: 'good', text: 'Listed on CoinGecko.' });

  score = clamp(score, 0, 100);
  return { score, tier: tierFor(score), factors, flags, liquidityUsd: liq, ageHours: ageH };
}

/**
 * Quick score for feed rows, from pool data alone (no extra requests).
 * Uses liquidity, age, traders, buy/sell balance and momentum.
 */
export function quickScore(pool) {
  const liq = num(pool.reserve_in_usd) || 0;
  const ageH = (Date.now() - Date.parse(pool.pool_created_at)) / 3.6e6;
  const tx = pool.transactions?.h24 || {};
  const buys = num(tx.buys) || 0, sells = num(tx.sells) || 0;
  const traders = num(tx.unique_traders) ?? ((num(tx.buyers) || 0) + (num(tx.sellers) || 0));
  const ratio = sells ? buys / sells : buys ? 99 : 0;
  const h1 = num(pool.price_change_percentage?.h1);

  let s = 0;
  s += liq >= 250_000 ? 35 : liq >= 100_000 ? 30 : liq >= 25_000 ? 22 : liq >= 5_000 ? 13 : liq >= 1_000 ? 5 : 0;
  s += !isFinite(ageH) ? 5 : ageH >= 24 * 30 ? 20 : ageH >= 24 * 7 ? 16 : ageH >= 24 ? 10 : ageH >= 6 ? 6 : ageH >= 1 ? 3 : 0;
  s += traders >= 1000 ? 25 : traders >= 250 ? 18 : traders >= 50 ? 11 : traders >= 10 ? 4 : 0;
  s += ratio >= 0.6 && ratio <= 2.5 ? 15 : buys + sells > 0 ? 4 : 0;
  s += h1 === null ? 2 : h1 <= -50 ? 0 : h1 <= -20 ? 2 : 5;
  s = clamp(Math.round(s), 0, 100);
  return { score: s, tier: tierFor(s), liquidityUsd: liq, ageHours: isFinite(ageH) ? ageH : null, traders };
}
