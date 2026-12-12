# Long Tail Hackathon — Memory / Handoff Notes
_Last updated: 2026-12-12 (session 1, later). Paste this file into a new chat to continue._

## Hackathon facts
- **Long Tail**: a CoinGecko API hackathon on Solana (Superteam Earn x CoinGecko). https://superteam.fun/earn/hackathon/long-tail
- **Deadline: 15 Dec 2026, 23:59 UTC.** Winners are announced 22 Dec.
- Tracks: AI Agents · Seeker Mobile Apps · Consumer Apps · Analytics/Data/Media · Trading. One project per track.
- Free CoinGecko Analyst plan for registered builders until 31 Dec (no webhooks). Register to get the key.
- Form: public GitHub repo, a demo video of 3 minutes or less, name + one-line pitch, "role of CoinGecko API", "how it uses Solana", X handles.
  A HUMAN must submit from their own Superteam Earn account. Build in public on X and tag @coingecko_api @superteam.
- Competitors seen: Graveyard (Trading: rug backtester), Long Tail Daily Brief (Analytics: daily brief and video).

## What we built: TAIL CHECK (Consumer Apps track)
"Will this Solana token survive?" A mobile-first PWA. Paste a mint, pool or $ticker → a 0–100 survival score with reasons.
- Code: https://github.com/legend1-0/tail-check (branch main, pushed).
- Stack: zero-dependency Node 18+ server (`server.js`), Vercel entry `api/index.js` + `vercel.json`, vanilla JS PWA in `public/`.
- `lib/gecko.js`: CoinGecko client. Env COINGECKO_API_KEY + COINGECKO_PLAN=pro|demo. With no key it falls back to the
  public GeckoTerminal API. Cache, merged in-flight requests, sliding-window rate limit, 429 retries.
- `lib/score.js`: 10 factors = 100 pts (liquidity 20, age 10, mint 12, freeze 8, top10 spread 15, holders 8, dev 7,
  trading 10, LP lock/curve 5, GT score 5). Hard caps: honeypot 5, liq<$1K 20, crash 25, <1h old 40, mint active 45.
  Tiers: 75 Built to last / 50 Watch closely / 25 Living dangerously / below that Likely roadkill. Also quickScore() for feed rows.
- `lib/routes.js`: /api/status, /api/feed?kind=new|trending, /api/check?q=, /api/tokens?mints=. A slur-name filter hides offensive tickers in the feed and search.
- Frontend tabs: Check (score ring, flags, sparkline, factor breakdown, pools, share card PNG on canvas plus X post),
  Fresh (new/trending feed, hide-roadkill), Watch (localStorage watchlist, alive/hurt/dead, Graveyard),
  Bag (Phantom/Solflare/Backpack connect or paste address → Solana RPC balances → scored holdings).
- Tests: `npm test` (8 passing). Run it: `npm start` → localhost:3000.
- Docs: README.md, docs/SUBMISSION.md (form answers, 2:45 demo script, X thread), docs/*.png screenshots.
- Verified with live data: BONK 83, WIF 87 "Built to last"; fresh pump.fun tokens get 20 "Likely roadkill".

## Environment notes (cloud session)
- Added api.coingecko.com, pro-api.coingecko.com and api.geckoterminal.com to the Default env network.
- Node fetch in the sandbox needs `NODE_USE_ENV_PROXY=1`. Token image CDNs, x.com and the Solana RPC are blocked in the sandbox (but fine for real users).
- The gh CLI token is invalid. To push: the user creates an empty GitHub repo, then use add_repo (push access) + git push.

## TODO (next steps)
- [~] User is filling the CoinGecko/Tally registration form (tracks: Consumer Apps + Analytics, Data & Media), which gets the Analyst API key
- [x] Repo created and pushed: legend1-0/tail-check
- [x] Registration form filled in (Consumer Apps + Analytics); 350-char pitch written
- [x] UI overhaul with callacob-brain taste (see Design below)
- [ ] Deploy (Vercel) with COINGECKO_API_KEY (Analyst key from the hackathon registration)
- [ ] Record the demo video (script in docs/SUBMISSION.md), post the X thread
- [ ] Fill in the Superteam Earn form before 15 Dec 23:59 UTC
- Nice-to-haves: Seeker TWA build (Bubblewrap), Mobile Wallet Adapter, push alerts when a watched token dies

## Design (UI overhaul, follows callacob-brain: emil-design-eng + mobile-native skills, lime/black taste)
- Palette: black #0a0a0b, lime #d4ff3a (built), amber #ffc23a (watch), orange #ff7a2f (danger), red #ff3d55 (roadkill), paper #f4f4f0, grey #8a8a8f.
- Type: Inter (opsz, Display cut) 780–800 weight, tight tracking; JetBrains Mono for numbers. Static film grain overlay.
- Check screen: kinetic hero (word blur-in), tier-coloured verdict panel, odometer score, 10-segment factor strip (tap → jump to factor).
- Floating capsule tab bar with a sliding lime indicator; lime toast; rows with tier edge plus filled score pill.
- Share card (canvas 1080x1350) and OG image redesigned to match the panel.
- Fixes: odometer uses clip-path (not overflow) so glyphs aren't clipped; Watch self-heals its baselines (base:'multi').
