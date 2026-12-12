// Tail Check: client app (vanilla JS, no build step).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TIER_COLOR = { built: '#d4ff3a', watch: '#ffc23a', danger: '#ff7a2f', roadkill: '#ff3d55' };
const TIER_LABEL = { built: 'Built to last', watch: 'Watch closely', danger: 'Living dangerously', roadkill: 'Likely roadkill' };
const STATUS_COLOR = { good: '#d4ff3a', warn: '#ffc23a', bad: '#ff3d55', unknown: '#5c5c63' };
const EXAMPLES = [
  { label: '$BONK', q: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: '$WIF', q: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { label: '$POPCAT', q: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr' },
];

// ---------------- formatting ----------------
const fmtUsd = (v) => {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  if (a >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(2)}`;
};
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const fmtPrice = (v) => {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  if (v >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 3 })}`;
  if (v >= 0.001) return `$${v.toFixed(5).replace(/0+$/, '')}`;
  const s = v.toFixed(20).split('.')[1];
  const zeros = s.match(/^0*/)[0].length;
  const sig = s.slice(zeros, zeros + 4).replace(/0+$/, '');
  return `$0.0${String(zeros).split('').map((d) => SUB[d]).join('')}${sig}`;
};
const fmtPct = (v) => (v === null || v === undefined || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)}%`);
const pctClass = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const fmtAge = (h) => {
  if (h === null || h === undefined || !isFinite(h)) return '?';
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 48) return `${Math.round(h)}h`;
  if (h < 24 * 60) return `${Math.round(h / 24)}d`;
  return `${Math.round(h / 24 / 30)}mo`;
};
const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '');
const ago = (iso) => fmtAge((Date.now() - Date.parse(iso)) / 3.6e6);

function avatar(img, sym, cls = '') {
  const letter = esc((sym || '?').replace(/^\$/, '').slice(0, 2).toUpperCase());
  if (!img) return `<div class="avatar ${cls}">${letter}</div>`;
  return `<img class="avatar ${cls}" src="${esc(img)}" alt="" loading="lazy" onerror="this.outerHTML='<div class=&quot;avatar ${cls}&quot;>${letter}</div>'">`;
}

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

async function api(path) {
  const res = await fetch(path);
  const body = await res.json().catch(() => ({ error: 'Bad response' }));
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
  return body;
}

// ---------------- storage ----------------
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const getWatch = () => store.get('tc.watch', []);
const setWatch = (w) => { store.set('tc.watch', w); updateWatchBadge(); };
const isWatched = (mint) => getWatch().some((w) => w.mint === mint);
function updateWatchBadge() {
  const n = getWatch().length, b = $('#watch-count');
  b.hidden = !n; b.textContent = n;
}

// ---------------- tabs / routing ----------------
let current = 'check';
function show(tab, push = true) {
  current = tab;
  $$('.view').forEach((v) => (v.hidden = v.dataset.view !== tab));
  $$('.tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  const idx = ['check', 'fresh', 'watch', 'bag'].indexOf(tab);
  $('.tab-ind').style.transform = `translateX(${idx * 100}%)`;
  if (push) history.pushState({ tab }, '', tab === 'check' ? (lastQuery ? `/?t=${encodeURIComponent(lastQuery)}` : '/') : `/#${tab}`);
  if (tab === 'fresh') loadFresh();
  if (tab === 'watch') loadWatch();
  window.scrollTo({ top: 0 });
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (!t) return;
  e.preventDefault();
  if (t.classList.contains('brand')) { lastQuery = ''; $('#result').innerHTML = ''; $('#hero').classList.remove('compact'); $('#q').value = ''; }
  show(t.dataset.tab);
});
window.addEventListener('popstate', () => route(false));
function route(push) {
  const p = new URLSearchParams(location.search);
  const hash = location.hash.slice(1);
  if (p.get('t')) { show('check', false); runCheck(p.get('t'), push); }
  else if (['fresh', 'watch', 'bag'].includes(hash)) show(hash, false);
  else show('check', false);
}

// ---------------- CHECK ----------------
let lastQuery = '';
let lastResult = null;

$('#examples').innerHTML = EXAMPLES.map((e) => `<button class="chip" data-q="${esc(e.q)}">${esc(e.label)}</button>`).join('')
  + '<button class="chip" data-fresh>Random fresh launch</button>';
$('#examples').addEventListener('click', async (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  if (c.dataset.q) return runCheck(c.dataset.q);
  try {
    const { items } = await api('/api/feed?kind=new');
    const pick = items[Math.floor(Math.random() * Math.min(items.length, 10))];
    if (pick) runCheck(pick.baseMint);
  } catch (err) { toast(err.message); }
});
$('#search').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) runCheck(q); });
$('#paste').addEventListener('click', async () => {
  try { const t = (await navigator.clipboard.readText()).trim(); if (t) { $('#q').value = t; runCheck(t); } }
  catch { $('#q').focus(); toast('Long-press the box to paste'); }
});

function skeleton() {
  return `<div class="result" aria-busy="true"><div class="tok"><div class="avatar skel"></div><div style="flex:1"><div class="skel" style="height:22px;width:55%"></div><div class="skel" style="height:12px;width:35%;margin-top:8px"></div></div></div>
  <div class="skel" style="height:330px;border-radius:28px"></div>
  <div class="stats"><div class="skel" style="height:64px"></div><div class="skel" style="height:64px"></div><div class="skel" style="height:64px"></div></div>
  <p class="hint" style="text-align:center;margin-top:16px">Pulling pools, holders and authorities from CoinGecko…</p></div>`;
}

async function runCheck(q, push = true) {
  q = q.trim().replace(/^\$/, '');
  lastQuery = q;
  $('#q').value = q;
  $('#q').blur();
  $('#hero').classList.add('compact');
  const out = $('#result');
  out.innerHTML = skeleton();
  // If the API is queueing (rate limit), say so instead of looking frozen.
  setTimeout(() => {
    const h = $('#result [aria-busy] .hint');
    if (h && lastQuery === q) h.textContent = 'CoinGecko is busy. Your check is queued and will land in a few seconds…';
  }, 5000);
  if (push) history.pushState({ tab: 'check' }, '', `/?t=${encodeURIComponent(q)}`);
  try {
    const data = await api(`/api/check?q=${encodeURIComponent(q)}`);
    if (lastQuery !== q) return;
    if (data.kind === 'search') return renderSearch(data);
    lastResult = data;
    renderToken(data);
    document.title = `${data.token.symbol}: ${data.score}/100 · Tail Check`;
  } catch (err) {
    out.innerHTML = `<div class="card err"><b>Couldn't check that</b>${esc(err.message)}</div>`;
  }
}

function renderSearch({ query, results }) {
  const out = $('#result');
  if (!results.length) { out.innerHTML = `<div class="empty"><b>No Solana pools match "${esc(query)}"</b>Try the token's mint address instead.</div>`; return; }
  out.innerHTML = `<h3 class="sec">Pick a token · ${results.length} matches</h3><ul class="list">${results.map(rowFeed).join('')}</ul>`;
}

// Odometer: each digit is a 0–9 column that rolls into place (CSS transform, compositor-only).
function odometer(n) {
  const digits = String(n).split('');
  return `<span class="odo" aria-hidden="true">${digits.map((d, i) => `<span class="odo-col" style="--d:${d};--i:${digits.length - 1 - i}"><span class="odo-reel">${'0123456789'.split('').map((x) => `<span>${x}</span>`).join('')}</span></span>`).join('')}</span>`;
}

// Factor strip: one segment per factor, width = its max weight, fill = points earned.
function strip(factors) {
  return `<div class="strip" aria-hidden="true">${factors.map((f, i) => `
    <button class="seg-f s-${f.status}" tabindex="-1" style="--w:${f.max};--f:${(f.points / f.max).toFixed(3)};--i:${i}" data-jump="${esc(f.id)}" title="${esc(f.label)}: ${f.points}/${f.max}"><i></i></button>`).join('')}</div>`;
}

function sparkline(candles) {
  if (!candles || candles.length < 3) return '';
  const closes = candles.map((c) => c[4]);
  const min = Math.min(...closes), max = Math.max(...closes);
  const W = 320, H = 64, pad = 4;
  const x = (i) => (i / (closes.length - 1)) * W;
  const y = (v) => (max === min ? H / 2 : pad + (1 - (v - min) / (max - min)) * (H - pad * 2));
  const pts = closes.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const chg = (closes.at(-1) / closes[0] - 1) * 100;
  const col = chg >= 0 ? '#d4ff3a' : '#ff3d55';
  const hours = Math.round((candles.at(-1)[0] - candles[0][0]) / 3600);
  return `<div class="spark enter" style="--e:3"><div class="spark-head"><span class="kicker">${hours}h price</span><span class="num ${pctClass(chg)}">${fmtPct(chg)}</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Price over the last ${hours} hours">
    <defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".2"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <polygon points="0,${H} ${pts} ${W},${H}" fill="url(#sg)"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></div>`;
}

const ICON = {
  eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>',
};
const FLAG_ICON = { bad: '✕', warn: '!', good: '✓' };

function watchBtn(on) { return `${on ? ICON.check : ICON.eye}<span>${on ? 'Watching' : 'Watch it'}</span>`; }

function renderToken(d) {
  const t = d.token, tier = d.tier.key;
  const watched = isWatched(t.mint);
  const gtUrl = `https://www.geckoterminal.com/solana/pools/${d.pools[0]?.address || ''}`;
  $('#result').innerHTML = `
  <article class="result">
    <header class="tok enter" style="--e:0">${avatar(t.image, t.symbol)}
      <div class="tok-id"><h2 class="tok-name">${esc(t.name)}</h2>
        <div class="tok-sub"><span>$${esc(t.symbol)}</span><button class="mint" id="copy-mint" aria-label="Copy mint address">${short(t.mint)}${ICON.copy}</button></div></div>
      <div class="price"><span class="num">${fmtPrice(t.priceUsd)}</span><small class="num ${pctClass(t.change24h)}">${fmtPct(t.change24h)}</small></div>
    </header>

    <section class="verdict v-${tier} enter" style="--e:1" role="img" aria-label="Survival score ${d.score} out of 100: ${esc(d.tier.label)}">
      <div class="v-top"><span class="kicker">Survival score</span><span class="kicker">/ 100</span></div>
      <div class="v-num">${odometer(d.score)}</div>
      <div class="v-tier">${esc(d.tier.label)}</div>
      ${strip(d.factors)}
      <p class="v-blurb">${esc(d.tier.blurb)}</p>
    </section>

    ${d.flags.length ? `<ul class="flags enter" style="--e:2">${d.flags.map((f) => `<li class="flag ${f.level}"><b>${FLAG_ICON[f.level]}</b>${esc(f.text)}</li>`).join('')}</ul>` : ''}

    <div class="stats enter" style="--e:2">
      <div class="stat"><span class="kicker">Liquidity</span><b class="num">${fmtUsd(d.liquidityUsd)}</b></div>
      <div class="stat"><span class="kicker">Age</span><b class="num">${fmtAge(d.ageHours)}</b></div>
      <div class="stat"><span class="kicker">${t.marketCapUsd ? 'Mkt cap' : 'FDV'}</span><b class="num">${fmtUsd(t.marketCapUsd || t.fdvUsd)}</b></div>
    </div>
    ${sparkline(d.candles)}

    <div class="actions enter" style="--e:3">
      <button class="btn ${watched ? 'on' : ''}" id="watch-btn">${watchBtn(watched)}</button>
      <button class="btn primary" id="share-btn">${ICON.share}<span>Share card</span></button>
    </div>

    <h3 class="sec">Why ${d.score}<span>${d.factors.length} factors · CoinGecko onchain</span></h3>
    <ol class="factors">${d.factors.map((f) => `
      <li class="factor" id="f-${esc(f.id)}"><div class="fl"><span class="dot s-${f.status}"></span>${esc(f.label)}</div><div class="fp num"><b>${f.points}</b>/${f.max}</div>
        <div class="bar"><i class="s-${f.status}" style="--f:${(f.points / f.max).toFixed(3)}"></i></div>
        <p class="fd">${esc(f.detail)}</p></li>`).join('')}
    </ol>

    ${d.pools.length ? `<h3 class="sec">Top pools<span>${d.pools.length} on Solana</span></h3><ul class="pools">${d.pools.map((p) => `
      <li><a class="pool" href="https://www.geckoterminal.com/solana/pools/${esc(p.address)}" target="_blank" rel="noopener">
        <div><b>${esc(p.name)}</b><small>${esc((p.dex || '').replace(/[-_]/g, ' '))} · ${ago(p.createdAt)} old</small></div>
        <div class="r"><span class="num">${fmtUsd(p.liquidityUsd)}</span><small class="num">vol ${fmtUsd(p.volume24h)}</small></div></a></li>`).join('')}</ul>` : ''}

    <nav class="links">
      <a href="${gtUrl}" target="_blank" rel="noopener">GeckoTerminal${ICON.arrow}</a>
      ${t.coingeckoId ? `<a href="https://www.coingecko.com/en/coins/${esc(t.coingeckoId)}" target="_blank" rel="noopener">CoinGecko${ICON.arrow}</a>` : ''}
      <a href="https://solscan.io/token/${esc(t.mint)}" target="_blank" rel="noopener">Solscan${ICON.arrow}</a>
      ${t.twitter ? `<a href="https://x.com/${esc(t.twitter)}" target="_blank" rel="noopener">@${esc(t.twitter)}${ICON.arrow}</a>` : ''}
    </nav>
    <p class="fine">Checked ${new Date(d.checkedAt).toLocaleTimeString()}. Scores describe onchain data, not the future. Not financial advice.</p>
  </article>`;

  // Roll the odometer and fill the strip on the next frame so the transitions run.
  requestAnimationFrame(() => requestAnimationFrame(() => $('.result')?.classList.add('in')));

  $('#copy-mint').onclick = () => navigator.clipboard?.writeText(t.mint).then(() => toast('Mint copied'));
  $('#watch-btn').onclick = () => toggleWatch(d);
  $('#share-btn').onclick = () => shareCard(d);
  $$('.seg-f').forEach((s) => (s.onclick = () => {
    const el = document.getElementById(`f-${s.dataset.jump}`);
    if (!el) return;
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    el.classList.remove('ping'); void el.offsetWidth; el.classList.add('ping');
  }));
}

function toggleWatch(d) {
  let w = getWatch();
  if (isWatched(d.token.mint)) { w = w.filter((x) => x.mint !== d.token.mint); toast('Removed from watch'); }
  else {
    w.unshift({ mint: d.token.mint, symbol: d.token.symbol, name: d.token.name, image: d.token.image, savedAt: new Date().toISOString(),
      liq: d.liquidityUsd, price: d.token.priceUsd, score: d.score, tier: d.tier.key });
    toast(`Watching $${d.token.symbol}`);
    // Baseline from the same endpoint the watch list re-checks with, so deltas compare like with like.
    api(`/api/tokens?mints=${d.token.mint}`).then(({ tokens }) => {
      const t = tokens[d.token.mint]; if (!t) return;
      setWatch(getWatch().map((x) => (x.mint === t.mint ? { ...x, liq: t.liquidityUsd, price: t.priceUsd ?? x.price, base: 'multi' } : x)));
    }).catch(() => {});
  }
  setWatch(w);
  const b = $('#watch-btn');
  if (b) { const on = isWatched(d.token.mint); b.classList.toggle('on', on); b.innerHTML = watchBtn(on); }
}

// ---------------- share card ----------------
function loadImg(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
    setTimeout(() => res(null), 3000);
  });
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

async function drawCard(d) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const col = TIER_COLOR[d.tier.key];
  const BLACK = '#0a0a0b', PAPER = '#f4f4f0', GREY = '#8a8a8f';
  const F = (w, s, mono) => `${w} ${s}px ${mono ? "'JetBrains Mono', monospace" : "Inter, system-ui, sans-serif"}`;
  const track = (t, px) => { x.letterSpacing = `${px}px`; return t; };

  x.fillStyle = BLACK; x.fillRect(0, 0, W, H);

  // header: lime tile logo + wordmark
  x.fillStyle = '#d4ff3a'; rr(x, 72, 64, 60, 60, 18); x.fill();
  x.strokeStyle = BLACK; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(87, 96); x.lineTo(98, 107); x.lineTo(118, 84); x.stroke();
  x.fillStyle = PAPER; x.font = F(750, 40); x.fillText(track('Tail Check', -1.5), 150, 107);
  x.fillStyle = GREY; x.font = F(500, 26, true); x.textAlign = 'right'; x.fillText(track(new Date().toISOString().slice(0, 10), 0), W - 72, 104); x.textAlign = 'left';

  // token line
  const img = await loadImg(d.token.image);
  x.save(); x.beginPath(); x.arc(122, 230, 50, 0, Math.PI * 2); x.closePath(); x.fillStyle = '#1c1c1f'; x.fill(); x.clip();
  if (img) x.drawImage(img, 72, 180, 100, 100);
  else { x.fillStyle = GREY; x.font = F(700, 38); x.textAlign = 'center'; x.fillText(d.token.symbol.slice(0, 2).toUpperCase(), 122, 244); x.textAlign = 'left'; }
  x.restore();
  x.fillStyle = PAPER; x.font = F(780, 64);
  let name = track(`$${d.token.symbol}`, -2.5); while (x.measureText(name).width > 820 && name.length > 4) name = name.slice(0, -2) + '…';
  x.fillText(name, 196, 236);
  x.fillStyle = GREY; x.font = F(500, 28, true); x.fillText(track(`${short(d.token.mint)}  ${fmtPrice(d.token.priceUsd)}`, 0), 198, 278);

  // verdict panel
  const px = 72, py = 340, pw = W - 144, ph = 700;
  x.fillStyle = col; rr(x, px, py, pw, ph, 56); x.fill();
  x.fillStyle = 'rgba(10,10,11,.62)'; x.font = F(650, 24); x.fillText(track('SURVIVAL SCORE', 4), px + 48, py + 70);
  x.textAlign = 'right'; x.fillText(track('/ 100', 4), px + pw - 48, py + 70); x.textAlign = 'left';
  x.fillStyle = BLACK; x.font = F(800, 340); x.fillText(track(String(d.score), -22), px + 30, py + 370);
  x.font = F(780, 76); x.fillText(track(d.tier.label, -3), px + 48, py + 480);
  // factor strip
  const total = d.factors.reduce((s, f) => s + f.max, 0), gap = 6, sw = pw - 96 - gap * (d.factors.length - 1);
  let sx = px + 48;
  d.factors.forEach((f) => {
    const w = (f.max / total) * sw;
    x.fillStyle = 'rgba(10,10,11,.16)'; rr(x, sx, py + 530, w, 26, 6); x.fill();
    x.fillStyle = BLACK; if (f.points > 0) { rr(x, sx, py + 530, Math.max(6, w * (f.points / f.max)), 26, 6); x.fill(); }
    sx += w + gap;
  });
  x.fillStyle = 'rgba(10,10,11,.75)'; x.font = F(500, 30);
  const words = d.tier.blurb.split(' '); let line = '', ly = py + 620;
  for (const w of words) { const t = line ? `${line} ${w}` : w; if (x.measureText(track(t, -.3)).width > pw - 96) { x.fillText(line, px + 48, ly); line = w; ly += 40; } else line = t; }
  x.fillText(line, px + 48, ly);

  // stats
  const stats = [['LIQUIDITY', fmtUsd(d.liquidityUsd)], ['AGE', fmtAge(d.ageHours)], ['HOLDERS', d.token.holders ? Intl.NumberFormat('en', { notation: 'compact' }).format(d.token.holders) : '–']];
  stats.forEach(([k, v], i) => {
    const bw = (pw - 32) / 3, bx = px + i * (bw + 16), by = 1072;
    x.strokeStyle = '#262629'; x.lineWidth = 2; rr(x, bx, by, bw, 132, 30); x.stroke();
    x.fillStyle = GREY; x.font = F(650, 20); x.fillText(track(k, 3), bx + 28, by + 48);
    x.fillStyle = PAPER; x.font = F(700, 44, true); x.fillText(track(v, -1.5), bx + 28, by + 102);
  });
  x.fillStyle = '#5c5c63'; x.font = F(500, 24); x.textAlign = 'center';
  x.fillText(track('Data: CoinGecko onchain API  ·  Not financial advice', 0), W / 2, 1286);
  x.textAlign = 'left'; x.letterSpacing = '0px';
  return c;
}

async function shareCard(d) {
  const btn = $('#share-btn'); btn.disabled = true;
  try {
    const canvas = await drawCard(d);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const url = `${location.origin}/?t=${d.token.mint}`;
    const text = `$${d.token.symbol} scored ${d.score}/100 on Tail Check: ${d.tier.label}.\n\nCheck any Solana long-tail token before you ape 👇\n${url}\n\nData by @coingecko_api #LongTail @superteam`;
    const file = new File([blob], `tailcheck-${d.token.symbol}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text }).catch(() => {});
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener'), 400);
      toast('Card saved. Attach it to your post.');
    }
  } catch (e) { toast('Could not make the card'); console.error(e); }
  finally { btn.disabled = false; }
}

// ---------------- FRESH ----------------
let freshKind = 'new', freshTimer = null, freshItems = [];
function rowFeed(i) {
  return `<li class="row r-${i.quick.tier}" data-mint="${esc(i.baseMint)}">${avatar(i.image, i.symbol, 'sm')}
    <div class="main"><div class="nm">$${esc(i.symbol)} <span style="color:var(--dim);font-weight:400">${esc(i.tokenName && i.tokenName !== i.symbol ? i.tokenName : '')}</span></div>
      <div class="meta">${fmtAge(i.quick.ageHours ?? (Date.now() - Date.parse(i.createdAt)) / 3.6e6)} · liq ${fmtUsd(i.liquidityUsd)} · <span class="${pctClass(i.change.h1)}">${fmtPct(i.change.h1)} 1h</span></div></div>
    <span class="pill p-${i.quick.tier}" title="${esc(i.quick.label)} (quick read)">${i.quick.score}</span></li>`;
}
function renderFresh() {
  const hide = $('#hide-roadkill').checked;
  const items = freshItems.filter((i) => !hide || i.quick.tier !== 'roadkill');
  $('#fresh-list').innerHTML = items.length ? items.map(rowFeed).join('') : '<li class="empty"><b>Everything here is roadkill</b>Untick the filter to see them anyway.</li>';
  const dead = freshItems.filter((i) => i.quick.tier === 'roadkill').length;
  $('#fresh-meta').textContent = `${freshItems.length} pools · ${dead} rated "Likely roadkill" on a quick read · refreshes every minute. Tap one for the full check.`;
}
async function loadFresh() {
  clearInterval(freshTimer);
  if (!freshItems.length) $('#fresh-list').innerHTML = Array.from({ length: 6 }, () => '<li class="skel" style="height:58px;margin:8px 0"></li>').join('');
  try {
    const { items } = await api(`/api/feed?kind=${freshKind}`);
    freshItems = items; renderFresh();
  } catch (e) { $('#fresh-list').innerHTML = `<li class="card err"><b>Feed unavailable</b>${esc(e.message)}</li>`; }
  freshTimer = setInterval(() => current === 'fresh' && loadFresh(), 60_000);
}
$$('.seg button').forEach((b) => b.addEventListener('click', () => {
  $$('.seg button').forEach((x) => x.setAttribute('aria-selected', x === b));
  freshKind = b.dataset.kind; freshItems = []; loadFresh();
}));
$('#hide-roadkill').addEventListener('change', renderFresh);
document.addEventListener('click', (e) => {
  const r = e.target.closest('.row[data-mint]');
  if (!r || e.target.closest('.rm')) return;
  show('check', false); runCheck(r.dataset.mint);
});

// ---------------- WATCH ----------------
function survival(w, now) {
  if (!now) return { state: 'unknown' };
  const liqChg = w.liq ? (now.liquidityUsd / w.liq - 1) * 100 : null;
  const priceChg = w.price && now.priceUsd ? (now.priceUsd / w.price - 1) * 100 : null;
  const dead = now.liquidityUsd < 500 || (liqChg !== null && liqChg <= -80);
  const hurt = !dead && ((liqChg !== null && liqChg <= -40) || (priceChg !== null && priceChg <= -60));
  return { state: dead ? 'dead' : hurt ? 'hurt' : 'alive', liqChg, priceChg };
}
async function loadWatch() {
  const w = getWatch();
  const list = $('#watch-list'), grave = $('#grave-list');
  if (!w.length) {
    list.innerHTML = '<li class="empty"><b>Nothing on watch yet</b>Check a token and tap "Watch it". Come back tomorrow to see if it made it.</li>';
    grave.innerHTML = ''; $('#grave-title').hidden = true; $('#watch-summary').innerHTML = ''; return;
  }
  list.innerHTML = w.map(() => '<li class="skel" style="height:58px;margin:8px 0"></li>').join('');
  let now = {};
  try { now = (await api(`/api/tokens?mints=${w.map((x) => x.mint).join(',')}`)).tokens; }
  catch (e) { toast(e.message); }
  // Baselines must come from the same endpoint as the re-check; repair any saved before that landed.
  let healed = false;
  for (const x of w) {
    const n = now[x.mint];
    if (n && x.base !== 'multi') { x.liq = n.liquidityUsd; x.price = n.priceUsd ?? x.price; x.base = 'multi'; healed = true; }
  }
  if (healed) setWatch(w);
  const rows = w.map((x) => ({ x, s: survival(x, now[x.mint]), n: now[x.mint] }));
  const row = ({ x, s, n }) => `<li class="row ${s.state === 'dead' ? '' : s.state === 'hurt' ? 'r-danger' : 'r-built'}" data-mint="${esc(x.mint)}">${avatar(x.image, x.symbol, 'sm')}
    <div class="main"><div class="nm">$${esc(x.symbol)}</div><div class="meta">saved ${ago(x.savedAt)} ago at ${x.score}/100 · liq ${fmtUsd(x.liq)} → ${fmtUsd(n?.liquidityUsd)}</div></div>
    <div class="delta"><b class="${pctClass(s.priceChg)}">${fmtPct(s.priceChg)}</b><span class="${pctClass(s.liqChg)}">liq ${fmtPct(s.liqChg)}</span></div>
    <span class="pill ${s.state === 'dead' ? 'p-dead' : s.state === 'hurt' ? 'p-danger' : 'p-built'}">${s.state === 'dead' ? 'RIP' : s.state === 'hurt' ? 'HURT' : 'ALIVE'}</span>
    <button class="rm" data-rm="${esc(x.mint)}" aria-label="Remove ${esc(x.symbol)}">×</button></li>`;
  const alive = rows.filter((r) => r.s.state !== 'dead'), dead = rows.filter((r) => r.s.state === 'dead');
  list.innerHTML = alive.length ? alive.map(row).join('') : '<li class="empty"><b>No survivors</b>Every token you watched has died. The long tail is brutal.</li>';
  grave.innerHTML = dead.map(row).join('');
  $('#grave-title').hidden = !dead.length;
  $('#watch-summary').innerHTML = `<div class="summary">
    <div class="stat"><span>Watching</span><b>${rows.length}</b></div>
    <div class="stat"><span>Alive</span><b class="up">${alive.length}</b></div>
    <div class="stat"><span>Graveyard</span><b class="down">${dead.length}</b></div></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rm]');
  if (!b) return;
  setWatch(getWatch().filter((x) => x.mint !== b.dataset.rm)); loadWatch();
});

// ---------------- BAG (Solana wallet) ----------------
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const STABLES = new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'So11111111111111111111111111111111111111112']);
const rpcUrl = () => store.get('tc.rpc', '') || 'https://api.mainnet-beta.solana.com';
$('#rpc').value = store.get('tc.rpc', '');
$('#rpc').placeholder = 'https://api.mainnet-beta.solana.com';
$('#rpc').addEventListener('change', (e) => store.set('tc.rpc', e.target.value.trim()));

async function rpc(method, params) {
  const res = await fetch(rpcUrl(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await res.json();
  if (j.error) throw new Error(`RPC: ${j.error.message}`);
  return j.result;
}

function provider() {
  return window.phantom?.solana || window.solflare || window.backpack?.solana || (window.solana?.connect ? window.solana : null);
}
$('#connect').addEventListener('click', async () => {
  const p = provider();
  if (!p) {
    if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
      location.href = `https://phantom.app/ul/browse/${encodeURIComponent(location.origin + '/#bag')}?ref=${encodeURIComponent(location.origin)}`;
    } else toast('No Solana wallet found. Paste an address instead.');
    return;
  }
  try {
    const r = await p.connect();
    const pk = (r?.publicKey || p.publicKey).toString();
    $('#owner').value = pk; scanBag(pk);
  } catch { toast('Wallet connection cancelled'); }
});
$('#bag-form').addEventListener('submit', (e) => { e.preventDefault(); const o = $('#owner').value.trim(); if (o) scanBag(o); });

async function scanBag(owner) {
  const out = $('#bag-result');
  out.innerHTML = `<div class="card"><div class="skel" style="height:22px;width:70%"></div><div class="skel" style="height:12px;margin-top:14px"></div><div class="skel" style="height:120px;margin-top:14px"></div></div>`;
  try {
    const [lamports, ...accs] = await Promise.all([
      rpc('getBalance', [owner]).then((r) => r.value),
      ...TOKEN_PROGRAMS.map((pid) => rpc('getTokenAccountsByOwner', [owner, { programId: pid }, { encoding: 'jsonParsed' }]).then((r) => r.value)),
    ]);
    const held = new Map();
    for (const a of accs.flat()) {
      const info = a.account.data.parsed?.info;
      const amt = Number(info?.tokenAmount?.uiAmount || 0);
      if (amt > 0) held.set(info.mint, (held.get(info.mint) || 0) + amt);
    }
    const mints = [...held.keys()].slice(0, 90);
    const { tokens } = mints.length ? await api(`/api/tokens?mints=${mints.join(',')}`) : { tokens: {} };
    const status = await api('/api/status').catch(() => ({}));
    const solUsd = (lamports / 1e9) * (status.sol?.usd || 0);

    const rows = mints.map((m) => {
      const t = tokens[m]; const amt = held.get(m);
      return { mint: m, amt, t, value: t?.priceUsd ? amt * t.priceUsd : 0, tier: STABLES.has(m) ? 'built' : t?.quick?.tier || 'unknown' };
    }).filter((r) => r.t).sort((a, b) => b.value - a.value);
    const unpriced = mints.length - rows.length;

    const total = rows.reduce((s, r) => s + r.value, 0) + solUsd;
    const by = { built: solUsd, watch: 0, danger: 0, roadkill: 0 };
    rows.forEach((r) => { if (by[r.tier] !== undefined) by[r.tier] += r.value; });
    const risky = total ? ((by.danger + by.roadkill) / total) * 100 : 0;
    const longTail = rows.filter((r) => !STABLES.has(r.mint));

    out.innerHTML = `<div class="card reveal">
      <p class="big">${fmtUsd(total)} across ${rows.length + 1} assets</p>
      <p class="blurb">${risky >= 1 ? `<b class="${risky > 40 ? 't-roadkill' : risky > 15 ? 't-danger' : 't-watch'}">${risky.toFixed(0)}%</b> of this bag sits in tokens rated "Living dangerously" or worse.` : 'No dangerous long-tail exposure found. Nice.'}${unpriced ? ` ${unpriced} token${unpriced > 1 ? 's have' : ' has'} no pool data at all (likely dust or spam).` : ''}</p>
      <div class="alloc">${Object.entries(by).map(([k, v]) => (total && v ? `<i style="width:${(v / total) * 100}%;background:${TIER_COLOR[k]}" title="${TIER_LABEL[k]}"></i>` : '')).join('')}</div>
      <div class="legend">${Object.entries(by).map(([k, v]) => `<span><i class="dot" style="background:${TIER_COLOR[k]}"></i>${TIER_LABEL[k]} ${fmtUsd(v)}</span>`).join('')}</div>
    </div>
    <h3 class="sec">Holdings · tap for the full check</h3>
    <ul class="list">
      <li class="row" style="cursor:default">${avatar('https://assets.coingecko.com/coins/images/4128/small/solana.png', 'SOL', 'sm')}<div class="main"><div class="nm">SOL</div><div class="meta">${(lamports / 1e9).toFixed(3)} SOL</div></div><div class="delta"><b>${fmtUsd(solUsd)}</b></div><span class="pill p-built">–</span></li>
      ${rows.map((r) => `<li class="row" data-mint="${esc(r.mint)}">${avatar(r.t.image, r.t.symbol, 'sm')}
        <div class="main"><div class="nm">$${esc(r.t.symbol)}</div><div class="meta">${r.amt.toLocaleString('en-US', { maximumFractionDigits: 2 })} · liq ${fmtUsd(r.t.liquidityUsd)}</div></div>
        <div class="delta"><b>${fmtUsd(r.value)}</b><span class="${pctClass(r.t.change24h)}">${fmtPct(r.t.change24h)}</span></div>
        <span class="pill p-${STABLES.has(r.mint) ? 'built' : r.t.quick?.tier || 'dead'}">${STABLES.has(r.mint) ? '★' : r.t.quick?.score ?? '–'}</span></li>`).join('')}
    </ul>
    ${longTail.length ? `<button class="btn" id="watch-all" style="width:100%;margin-top:10px">${ICON.eye}Watch all ${longTail.length} long-tail tokens</button>` : ''}`;
    const wa = $('#watch-all');
    if (wa) wa.onclick = () => {
      const w = getWatch(); const have = new Set(w.map((x) => x.mint));
      longTail.filter((r) => !have.has(r.mint)).forEach((r) => w.push({ mint: r.mint, symbol: r.t.symbol, name: r.t.name, image: r.t.image, savedAt: new Date().toISOString(), base: 'multi', liq: r.t.liquidityUsd, price: r.t.priceUsd, score: r.t.quick?.score ?? 0, tier: r.t.quick?.tier || 'roadkill' }));
      setWatch(w); toast('Added to Survival watch');
    };
  } catch (e) {
    out.innerHTML = `<div class="card err"><b>Couldn't scan that wallet</b>${esc(e.message)}. ${/RPC|fetch/i.test(e.message) ? 'The public RPC may be rate-limiting you. Add your own in RPC settings below.' : ''}</div>`;
  }
}

// ---------------- boot ----------------
async function ticker() {
  try {
    const s = await api('/api/status');
    $('#source').textContent = s.keyed ? 'CoinGecko API key active' : 'public onchain tier';
    if (s.sol?.usd) $('#ticker').innerHTML = `SOL <b>$${s.sol.usd.toFixed(2)}</b> <span class="${pctClass(s.sol.change24h)}">${fmtPct(s.sol.change24h)}</span>`;
  } catch { /* optional */ }
}
updateWatchBadge();
ticker(); setInterval(ticker, 120_000);
route(false);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
