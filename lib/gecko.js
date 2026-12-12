// CoinGecko onchain client with caching, rate limiting and retry.
//
// With COINGECKO_API_KEY set, requests go to the CoinGecko API
// (pro-api for paid plans such as the hackathon Analyst plan, api for Demo keys).
// With no key, it falls back to the public GeckoTerminal API, which serves the
// same CoinGecko onchain dataset at a lower rate limit.

const KEY = process.env.COINGECKO_API_KEY || '';
const PLAN = (process.env.COINGECKO_PLAN || 'pro').toLowerCase(); // 'pro' | 'demo'

const SOURCES = {
  pro: { base: 'https://pro-api.coingecko.com/api/v3/onchain', header: 'x-cg-pro-api-key', perMin: 400 },
  demo: { base: 'https://api.coingecko.com/api/v3/onchain', header: 'x-cg-demo-api-key', perMin: 28 },
  public: { base: 'https://api.geckoterminal.com/api/v2', header: null, perMin: 26 },
};

const source = KEY ? (PLAN === 'demo' ? SOURCES.demo : SOURCES.pro) : SOURCES.public;
const sourceName = KEY ? `coingecko-${PLAN === 'demo' ? 'demo' : 'pro'}` : 'geckoterminal-public';

// ---------- cache ----------
const cache = new Map(); // url -> { exp, value }
const inflight = new Map(); // url -> Promise
const MAX_CACHE = 2000;

function cacheGet(url) {
  const hit = cache.get(url);
  if (!hit) return undefined;
  if (hit.exp < Date.now()) { cache.delete(url); return undefined; }
  return hit.value;
}
function cacheSet(url, value, ttlMs) {
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(url, { exp: Date.now() + ttlMs, value });
}

// ---------- sliding-window rate limiter ----------
const stamps = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function slot() {
  for (;;) {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 60_000) stamps.shift();
    if (stamps.length < source.perMin) { stamps.push(now); return; }
    await sleep(60_000 - (now - stamps[0]) + 50);
  }
}

export class GeckoError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/**
 * GET an onchain path such as `/networks/solana/new_pools`.
 * @param {string} path
 * @param {{ttl?: number}} opts ttl in ms (default 60s)
 */
export async function onchain(path, { ttl = 60_000 } = {}) {
  const url = source.base + path;
  const cached = cacheGet(url);
  if (cached !== undefined) return cached;
  if (inflight.has(url)) return inflight.get(url);

  const p = (async () => {
    let lastErr;
    for (let attempt = 0; attempt < 4; attempt++) {
      await slot();
      const headers = { accept: 'application/json' };
      if (source.header) headers[source.header] = KEY;
      let res;
      try {
        res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
      } catch (e) {
        lastErr = new GeckoError(502, `Upstream unreachable: ${e.message}`);
        await sleep(800 * (attempt + 1));
        continue;
      }
      if (res.status === 429) {
        lastErr = new GeckoError(429, 'Rate limited by CoinGecko, try again in a moment');
        await sleep(1500 * (attempt + 1));
        continue;
      }
      if (res.status === 404) {
        cacheSet(url, null, 5 * 60_000);
        return null;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new GeckoError(res.status, `CoinGecko ${res.status}: ${body.slice(0, 200)}`);
      }
      const json = await res.json();
      cacheSet(url, json, ttl);
      return json;
    }
    throw lastErr || new GeckoError(502, 'Upstream failed');
  })();

  inflight.set(url, p);
  try { return await p; } finally { inflight.delete(url); }
}

// Core (non-onchain) CoinGecko endpoint, used for the SOL price ticker.
// Works keyless on api.coingecko.com; uses the key when one is present.
export async function core(path, { ttl = 60_000 } = {}) {
  const base = KEY && PLAN !== 'demo' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const url = base + path;
  const cached = cacheGet(url);
  if (cached !== undefined) return cached;
  const headers = { accept: 'application/json' };
  if (KEY) headers[PLAN === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key'] = KEY;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new GeckoError(res.status, `CoinGecko ${res.status}`);
  const json = await res.json();
  cacheSet(url, json, ttl);
  return json;
}

export const sourceInfo = () => ({ source: sourceName, keyed: Boolean(KEY) });
