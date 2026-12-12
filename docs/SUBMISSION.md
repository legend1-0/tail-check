# Long Tail submission kit: Tail Check

Deadline: **15 Dec 2026, 23:59 UTC**. You have to submit it yourself from your own Superteam Earn account.
Track: **Consumer Apps with CoinGecko Data** (backup: Seeker Mobile Apps, if it is wrapped as an Android TWA).

## Form answers (copy and paste)

**Project name:** Tail Check

**One-line pitch:** Will this Solana token survive? Paste any mint and get an explainable 0–100 survival score, a shareable card and a watchlist that tracks whether it lived or died, all powered by CoinGecko onchain data.

**Repo:** https://github.com/<you>/tail-check

**Demo video:** <Loom/YouTube link>

**What role does the CoinGecko API play in your project?**
It is the entire data layer. Tail Check calls 9 CoinGecko endpoints. `tokens/{mint}/info` provides mint/freeze authority, holder count and top-10 concentration, developer holding %, GT Score, honeypot status and launchpad (bonding-curve) state. `tokens/{mint}?include=top_pools` and `pools/{addr}` provide liquidity across every pool plus locked-liquidity %. `pools/{addr}/ohlcv` draws the 72h chart. `new_pools` and `trending_pools` power the live Fresh feed. `search/pools` resolves $tickers. `tokens/multi` re-scores watchlists and whole wallets 30 tokens per call. `/simple/price` drives the SOL ticker. These feed a transparent 10-factor survival score in which every point is traced back to a specific CoinGecko field. Calls run through a server-side proxy with caching, request merging and rate limiting, so the key never reaches the client.

**How does your project use Solana?**
It scores Solana SPL tokens and their pools (Raydium, Meteora, Orca, pump.fun bonding curves) and uses Solana-specific risk signals: mint and freeze authority. Bag check connects Phantom, Solflare or Backpack (or a Phantom deep link on mobile) and reads balances straight from Solana RPC (`getBalance`, `getTokenAccountsByOwner` for SPL Token and Token-2022). It then scores every holding and shows how much of the wallet sits in fragile long-tail tokens. It is an installable mobile PWA, ready for the Seeker.

**Team X handles:** @<your handle> (solo)

**Feedback on the CoinGecko API (optional):**
`tokens/{mint}/info` is excellent: authorities, holders, dev % and launchpad state in one call. Two wishes: holder data often reads `null` for tokens under an hour old, which is exactly when users need it most; and `tokens/multi?include=top_pools` returns fewer pools than `tokens/{mint}?include=top_pools`, so liquidity totals differ between the two.

---

## Demo video script (about 2:45)

**0:00–0:15 Hook.** Screen: the Fresh feed scrolling.
"Right now, a new Solana token launches every few seconds, and most are dead within a day. Tail Check tells you in two seconds whether one will survive, and shows you why."

**0:15–0:55 Check.** Tap $BONK.
"Paste a mint, a pool or a ticker. BONK scores 83: Built to last. Every point is explained. Ten factors, all from CoinGecko's onchain API: liquidity across every pool, mint and freeze authority, top-10 holder concentration, developer bag, trading health, locked liquidity and CoinGecko's own GT Score."

**0:55–1:30 The long tail.** Fresh tab, tap a 2-minute-old pump.fun token.
"Now the real long tail. Two minutes old, $40 of liquidity: Likely roadkill. Hard caps mean one fatal signal (a honeypot, dust liquidity, a crash) outweighs everything else. And Hide roadkill cleans up the feed."

**1:30–1:55 Share.** Tap Share card.
"Every check makes a shareable card, so warning your group chat takes one tap. The link opens straight to the live check."

**1:55–2:20 Survival watch.** Tap Watch it, then open the Watch tab.
"Watch a token and Tail Check tracks its liquidity and price from the moment you saved it. When it dies, it goes to the Graveyard. That turns the long tail into something you can learn from."

**2:20–2:40 Bag check.** Connect a wallet.
"Connect your Solana wallet. It's read-only. Every token you hold is scored, and you see what share of your bag is living dangerously."

**2:40–2:50 Close.**
"Tail Check: survival odds for the long tail. Built on the CoinGecko API, on Solana."

Recording tips: use a phone-sized window (about 400×860), set an API key so nothing rate-limits, and do one take per section.

---

## X build-in-public thread

1/ Most Solana tokens die within 24h. So I built **Tail Check**: paste any mint, get an explainable survival score in 2 seconds. Built for #LongTail with @coingecko_api × @superteam 🧵

2/ 10 factors, 100 points, all from CoinGecko onchain data: liquidity depth, mint and freeze authority, holder spread, dev bag, trading health, LP lock, GT Score. Every point is shown with a reason. No black box.

3/ One fatal signal beats everything: honeypot → max 5. Under $1K liquidity → max 20. Crashed −80% → max 25.

4/ Survival watch: save a token, then check back. Dead ones go to the Graveyard 🪦

5/ Bag check: connect your Solana wallet and see what % of your bag is "Living dangerously". Read-only.

6/ Try it: <link> · Code: <repo>
