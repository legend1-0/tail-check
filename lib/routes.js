import { onchain, core, sourceInfo, GeckoError } from './gecko.js';
import { scoreToken, quickScore } from './score.js';

const NET = 'solana';
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const num = (v) => (v === null || v === undefined ? null : Number(v));
// Hide tokens whose names are slurs (launchpads let anyone name a token anything).
const BLOCK = /n[i1!]gg|f[a@]gg?[o0]t|k[i1]ke|r[e3]t[a@]rd|tr[a@]nn(y|ie)|ch[i1]nk|sp[i1]c\b|wetback|hitler|nazi/i;
const clean = (...names) => !names.some((n) => n && BLOCK.test(String(n).replace(/\s+/g, '')));
const sym = (s) => String(s || '').replace(/^\$+/, '');
const idAddr = (id) => (id ? id.split('_').slice(1).join('_') : null);

function poolSummary(p) {
  const a = p.attributes;
  return {
    address: a.address,
    name: a.name,
    dex: idAddr(p.relationships?.dex?.data?.id) || null,
    baseMint: idAddr(p.relationships?.base_token?.data?.id),
    quoteMint: idAddr(p.relationships?.quote_token?.data?.id),
    liquidityUsd: num(a.reserve_in_usd),
    volume24h: num(a.volume_usd?.h24),
    priceUsd: num(a.base_token_price_usd),
    change: {
      m5: num(a.price_change_percentage?.m5),
      h1: num(a.price_change_percentage?.h1),
      h24: num(a.price_change_percentage?.h24),
    },
    fdvUsd: num(a.fdv_usd),
    createdAt: a.pool_created_at,
    tx24: a.transactions?.h24 || null,
  };
}

function tokenImages(included = []) {
  const m = {};
  for (const inc of included) {
    if (inc.type === 'token') m[inc.attributes.address] = { image: inc.attributes.image_url, symbol: inc.attributes.symbol, name: inc.attributes.name };
  }
  return m;
}

// ---------------- /api/status ----------------
export async function status() {
  let sol = null;
  try {
    const p = await core('/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true', { ttl: 60_000 });
    sol = { usd: p.solana?.usd ?? null, change24h: p.solana?.usd_24h_change ?? null };
  } catch { /* ticker is optional */ }
  return { ...sourceInfo(), sol, time: new Date().toISOString() };
}

// ---------------- /api/feed ----------------
export async function feed({ kind = 'new' }) {
  const path = kind === 'trending'
    ? `/networks/${NET}/trending_pools?include=base_token&duration=1h`
    : `/networks/${NET}/new_pools?include=base_token`;
  const json = await onchain(path, { ttl: 45_000 });
  const imgs = tokenImages(json?.included);
  const items = (json?.data || []).filter((p) => clean(p.attributes.name)).map((p) => {
    const s = poolSummary(p);
    const q = quickScore(p.attributes);
    const t = imgs[s.baseMint] || {};
    return { ...s, symbol: sym(t.symbol || s.name.split(' / ')[0]), tokenName: t.name || null, image: t.image && !t.image.includes('missing') ? t.image : null, quick: { score: q.score, tier: q.tier.key, label: q.tier.label, traders: q.traders, ageHours: q.ageHours } };
  });
  return { kind, items };
}

// ---------------- /api/tokens (watchlist + wallet bag) ----------------
export async function tokens({ mints = '' }) {
  const list = [...new Set(mints.split(',').map((s) => s.trim()).filter((s) => BASE58.test(s)))].slice(0, 90);
  const out = {};
  for (let i = 0; i < list.length; i += 30) {
    const chunk = list.slice(i, i + 30);
    const json = await onchain(`/networks/${NET}/tokens/multi/${chunk.join(',')}?include=top_pools`, { ttl: 60_000 });
    const pools = new Map((json?.included || []).filter((x) => x.type === 'pool').map((x) => [x.id, x]));
    for (const t of json?.data || []) {
      const a = t.attributes;
      const tp = (t.relationships?.top_pools?.data || []).map((r) => pools.get(r.id)).filter(Boolean)
        .sort((x, y) => (num(y.attributes.reserve_in_usd) || 0) - (num(x.attributes.reserve_in_usd) || 0));
      const liq = tp.reduce((s, p) => s + (num(p.attributes.reserve_in_usd) || 0), 0);
      const q = tp[0] ? quickScore({ ...tp[0].attributes, reserve_in_usd: liq }) : null;
      out[a.address] = {
        mint: a.address, name: a.name, symbol: sym(a.symbol),
        image: a.image_url && !a.image_url.includes('missing') ? a.image_url : null,
        priceUsd: num(a.price_usd), fdvUsd: num(a.fdv_usd), liquidityUsd: liq,
        change24h: tp[0] ? num(tp[0].attributes.price_change_percentage?.h24) : null,
        quick: q ? { score: q.score, tier: q.tier.key, label: q.tier.label } : null,
      };
    }
  }
  return { tokens: out };
}

// ---------------- /api/check ----------------
export async function check({ q = '' }) {
  q = q.trim();
  if (!q) throw new GeckoError(400, 'Paste a token mint, a pool address or a ticker');

  if (!BASE58.test(q)) {
    const json = await onchain(`/search/pools?query=${encodeURIComponent(q)}&network=${NET}&include=base_token`, { ttl: 120_000 });
    const imgs = tokenImages(json?.included);
    const seen = new Set();
    const results = [];
    for (const p of json?.data || []) {
      if (!clean(p.attributes.name)) continue;
      const s = poolSummary(p);
      if (seen.has(s.baseMint)) continue;
      seen.add(s.baseMint);
      const t = imgs[s.baseMint] || {};
      const qs = quickScore(p.attributes);
      results.push({ ...s, symbol: sym(t.symbol || s.name.split(' / ')[0]), tokenName: t.name, image: t.image && !t.image.includes('missing') ? t.image : null, quick: { score: qs.score, tier: qs.tier.key, label: qs.tier.label } });
    }
    return { kind: 'search', query: q, results: results.slice(0, 12) };
  }

  // Address: try it as a token mint first, then as a pool.
  let mint = q;
  let tok = await onchain(`/networks/${NET}/tokens/${q}?include=top_pools`, { ttl: 60_000 });
  if (!tok) {
    const pool = await onchain(`/networks/${NET}/pools/${q}`, { ttl: 60_000 });
    if (!pool) throw new GeckoError(404, 'No Solana token or pool found at that address');
    mint = idAddr(pool.data.relationships?.base_token?.data?.id);
    tok = await onchain(`/networks/${NET}/tokens/${mint}?include=top_pools`, { ttl: 60_000 });
    if (!tok) throw new GeckoError(404, 'Token for that pool not found');
  }
  return analyzeToken(mint, tok);
}

async function analyzeToken(mint, tok) {
  const infoJson = await onchain(`/networks/${NET}/tokens/${mint}/info`, { ttl: 5 * 60_000 });
  const info = infoJson?.data?.attributes || {};
  const t = tok.data.attributes;
  const poolObjs = (tok.included || []).filter((x) => x.type === 'pool')
    .sort((a, b) => (num(b.attributes.reserve_in_usd) || 0) - (num(a.attributes.reserve_in_usd) || 0));
  const pools = poolObjs.map((p) => p.attributes);

  let mainPool = null, candles = [];
  if (poolObjs[0]) {
    const addr = poolObjs[0].attributes.address;
    const side = idAddr(poolObjs[0].relationships?.base_token?.data?.id) === mint ? 'base' : 'quote';
    const [mp, oh] = await Promise.all([
      onchain(`/networks/${NET}/pools/${addr}`, { ttl: 60_000 }).catch(() => null),
      onchain(`/networks/${NET}/pools/${addr}/ohlcv/hour?aggregate=1&limit=72&currency=usd&token=${side}`, { ttl: 120_000 }).catch(() => null),
    ]);
    mainPool = mp?.data?.attributes || null;
    candles = (oh?.data?.attributes?.ohlcv_list || []).slice().reverse();
  }

  const result = scoreToken({ info, pools, mainPool });
  const main = poolObjs[0] ? poolSummary(poolObjs[0]) : null;

  return {
    kind: 'token',
    token: {
      mint,
      name: t.name,
      symbol: sym(t.symbol),
      image: info.image_url && !info.image_url.includes('missing') ? info.image_url : null,
      priceUsd: num(t.price_usd),
      fdvUsd: num(t.fdv_usd),
      marketCapUsd: num(t.market_cap_usd),
      change24h: main?.change.h24 ?? null,
      categories: info.categories || [],
      coingeckoId: info.coingecko_coin_id || null,
      twitter: info.twitter_handle || null,
      telegram: info.telegram_handle || null,
      websites: info.websites || [],
      launchpad: info.launchpad_details || null,
      holders: info.holders?.count ?? null,
      top10: info.holders?.distribution_percentage?.top_10 ?? null,
    },
    score: result.score,
    tier: result.tier,
    factors: result.factors,
    flags: result.flags,
    liquidityUsd: result.liquidityUsd,
    ageHours: result.ageHours,
    pools: poolObjs.slice(0, 5).map(poolSummary),
    candles,
    checkedAt: new Date().toISOString(),
  };
}
