# Tail Check

**Will this Solana token survive?** Paste any mint and get an explainable 0–100 survival score in seconds, built only from **CoinGecko onchain API** data.

Built for **Long Tail: a CoinGecko API hackathon on Solana** (Superteam Earn × CoinGecko), Consumer Apps track.

<p>
  <img src="docs/check.png" width="250" alt="Token check screen">
  <img src="docs/fresh.png" width="250" alt="Fresh launches feed">
  <img src="docs/share-card.png" width="250" alt="Shareable survival card">
</p>

## Design

Black base, lime brand (`#D4FF3A`), paper-white type. Inter Display headlines lead the design, and all numbers use mono. The verdict is a tier-coloured panel with an **odometer** score (each digit rolls into place) and a **10-segment factor strip** where segment width = the factor's weight and fill = the points earned. Tap a segment to jump to its explanation.

Motion follows design-engineering rules: custom ease-out curves, press feedback at `scale(.97)`, transform/opacity only, staggered entrances, hover effects only on devices with a mouse, and a reduced-motion mode that keeps fades but drops movement. Mobile-native details: safe-area insets, `dvh`, 16px inputs, no tap flash, no pull-to-refresh hijack, and a floating tab bar with a sliding indicator.

## The problem

Thousands of tokens launch on Solana every day, and most of them are dead within 24 hours. Before buying, people either ape in blind or open five tabs (DEX screener, holder explorer, authority checker, socials) and still have no clear answer.

Tail Check turns that into **one number with reasons**: a survival score, a plain-English verdict and a breakdown that shows exactly where every point came from.

## Features

| | |
|---|---|
| **Check** | Paste a mint, a pool address or a `$ticker`. You get the score, a verdict tier, red/green flags, a 72-hour price chart, the top pools and a factor-by-factor "Why this score?" breakdown. |
| **Share card** | A 1080×1350 card made on the device, shared with the native share sheet, or downloaded with a ready-made X post. Deep links (`/?t=<mint>`) open straight to the check. |
| **Fresh** | A live feed of new and trending Solana pools with a quick survival read on each row. Refreshes every minute, and "Hide roadkill" filters out the junk. |
| **Survival watch** | Save a token and Tail Check tracks liquidity and price *since the moment you saved it*. Tokens that die move to the **Graveyard**. |
| **Bag check** | Connect Phantom, Solflare or Backpack, or paste any address. It reads your SPL and Token-2022 balances from Solana and scores every holding, then tells you what % of your bag sits in "Living dangerously" or worse. Read-only: nothing is signed. |
| **PWA** | Installable, mobile-first and offline shell, ready for the Solana Seeker and its dApp Store as a TWA. |

## The survival score

Ten factors, 100 points in total. Every factor is shown to the user with its points and a reason.

| Factor | Max | Source (CoinGecko onchain) |
|---|---|---|
| Liquidity depth (all top pools) | 20 | `tokens/{mint}?include=top_pools` → `reserve_in_usd` |
| Time alive | 10 | `pool_created_at` of the oldest pool |
| Mint authority revoked | 12 | `tokens/{mint}/info` → `mint_authority` |
| Freeze authority revoked | 8 | `tokens/{mint}/info` → `freeze_authority` |
| Holder spread (top 10 %) | 15 | `info.holders.distribution_percentage.top_10` |
| Holder count | 8 | `info.holders.count` |
| Developer bag | 7 | `info.developer_holding_percentage` |
| Trading health (traders, buy/sell balance) | 10 | `transactions.h24` |
| Liquidity lock / bonding curve | 5 | `pools/{addr}` → `locked_liquidity_percentage`, `info.launchpad_details` |
| GT Score | 5 | `info.gt_score` |

**Hard caps.** One fatal signal outweighs everything else. A honeypot caps the score at 5, under $1K of liquidity at 20, a crash (−80% in 24h or −60% in 1h) at 25, under an hour old at 40, and an active mint authority at 45.

**Tiers:** 75+ *Built to last* · 50+ *Watch closely* · 25+ *Living dangerously* · below that, *Likely roadkill*.

The feed rows use a cheaper **quick read** (liquidity, age, traders, buy/sell balance, momentum) from pool data that is already loaded, so no extra API calls are needed.

## How it uses the CoinGecko API

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/new_pools` | Fresh feed |
| `/onchain/networks/solana/trending_pools` | Trending feed |
| `/onchain/search/pools` | `$ticker` search |
| `/onchain/networks/solana/tokens/{mint}` (`include=top_pools`) | Price, FDV, all pools |
| `/onchain/networks/solana/tokens/{mint}/info` | Authorities, holders, dev %, GT Score, honeypot, launchpad, socials |
| `/onchain/networks/solana/pools/{pool}` | Locked liquidity |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | 72-hour chart |
| `/onchain/networks/solana/tokens/multi/{mints}` | Watchlist and wallet scoring, 30 tokens per call |
| `/simple/price` | SOL ticker |

The server proxies every call, so **the API key never reaches the browser**. It caches responses (45 s – 5 min depending on the endpoint), merges duplicate in-flight requests, runs a sliding-window rate limiter and retries 429s with backoff.

## How it uses Solana

- All scored data is Solana onchain data: SPL mints, Raydium, Meteora, Orca and pump.fun pools.
- **Bag check** connects to Solana wallets (Phantom, Solflare, Backpack, or a Phantom deep link on mobile). It reads balances straight from Solana RPC with `getBalance` and `getTokenAccountsByOwner` for both the SPL Token and Token-2022 programs.
- Mint and freeze authority checks are Solana SPL-specific risk signals.

## Run it

Requires Node 18+. There are no dependencies.

```bash
git clone <this repo> && cd tail-check
cp .env.example .env   # optional: add your CoinGecko API key
COINGECKO_API_KEY=your_key COINGECKO_PLAN=pro npm start
# → http://localhost:3000
```

- `COINGECKO_PLAN=pro` is for paid or Analyst keys (`pro-api.coingecko.com`). Use `demo` for free Demo keys.
- With no key, it falls back to the public GeckoTerminal endpoints (the same CoinGecko onchain data, at lower rate limits).
- Tests: `npm test`.

### Deploy

- **Vercel:** `vercel` and nothing else (`vercel.json` routes `/api/*` to one serverless function). Set `COINGECKO_API_KEY` in the project's env vars.
- **Render / Railway / Fly:** start command `npm start`.

## Project layout

```
server.js           zero-dependency Node server (static files + /api)
api/index.js        Vercel serverless entry
lib/gecko.js        CoinGecko client: cache, rate limit, retries, key handling
lib/score.js        survival score + quick score (pure functions, unit-tested)
lib/routes.js       /api/check, /api/feed, /api/tokens, /api/status
public/             PWA: index.html, app.js, styles.css, sw.js, manifest
test/               node:test unit tests for the scoring engine
```

## Disclaimer

Tail Check describes onchain data. It does not predict the future and is not financial advice.

MIT License.
