# token-radar-01-v2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/karyawan-001/token-radar-01-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/karyawan-001/token-radar-01-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Northstar Radar ranks the pre-token protocols of a frozen DefiLlama snapshot by what their token launch would be worth — priced from each category's own live-token peers, crossed with a fitted probability the protocol ever launches, and costed to the dollar with a farm plan for every row. It covers the whole 40-protocol watchlist, accounts for all 758 protocols, and tests both of its models blind before it believes them.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=7n7dapse&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## What it does

`main.ts` reads the sealed snapshot, fits the peer model, and writes:

- `board.json` — 194 ranked rows (the 40-protocol watchlist plus the 154 best
  early finds), each with an implied value, launch odds, a net-per-hour farm
  verdict, a bootstrap rank range and an 8-step costed farm plan; plus the
  full ledger of the other 564 protocols.
- `dashboard/` — a static, offline page: the board (sortable, filterable), a
  detail view per protocol, a side-by-side compare of up to three, what-if
  sliders that re-price every verdict, a scatter of the fitted size curve, and
  a model lab showing every fit and test.
- `screenshots/` — the board, a detail view and a filtered view, 1440×900.
- `dossier.json` — built by the kit's `vendor/makefun-board.ts`.

## The model (peerfit-1)

- **Value.** Each category's median market-cap-per-TVL among its live-token
  peers, winsorised at the 90th percentile of live multiples and shrunk toward
  the global median, tilted by the fitted log-log size slope (multiples fall
  as TVL grows). No protocol name, multiple or score is hardcoded.
- **Odds.** Logistic regression on all 758 protocols (TVL, age, 7-day growth,
  category launch rate, plus a placebo term that is fitted and rejected).
- **Expected value** = peer value × odds. **Farm verdicts** net a stated 0.1%
  airdrop share against per-chain gas and fees: FARM at net ≥ $500/hour, THIN
  at ≥ $50/hour, else SKIP.
- **Integrity.** A launch candidate records no token and is none of these: a
  bridge, a liquid-staking or restaking product, a CEX, a versioned copy, a
  wrapped or staked product, or an exchange listing. A protocol whose sibling
  already trades a token is set aside too. All 148 set-aside protocols are
  listed with their reason.

## Validation (fitted and tested at every run)

- Blind (held-out) miss **×4.39** on 25 held-out live tokens; naive baseline
  (TVL × median multiple) misses by ×5.49 on the same protocols.
- Walk-forward miss **×3.89** on 43 protocols listed after 2024-06-01,
  fitted only on older listings.
- Launch-odds Brier score **0.159** on 141 held-out protocols (0 is perfect,
  0.25 is a coin flip). Placebo coefficient −0.007 — the noise term carries
  no signal.
- Rank ranges from 40 bootstrap refits of the value model, shown per row.

## Files

- `main.ts` — entrypoint (Node 22, standard library only)
- `lib/peerfit.ts` — the fitted model, validation, farm plans
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte
- `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js` — the page
- `screenshots/` — the three screenshots
