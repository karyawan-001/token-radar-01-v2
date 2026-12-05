# Research — what the top 10 of token-radar-01 do (6 Dec 2026)

Leaderboard then: 29,399 entries. The top 10 all sit at 20 wins / 0 losses in
development, provisional rates 0.963636–0.966767, and all keep their source
withheld — no top-10 repository is visible through the API, so nothing here
is copied from an entry; the patterns below come from the public
leaderboard summaries, the bounty rules, and one public article.

## The top 10 (rates are provisional dev rates)

1. kiencx — "Launch Radar v4: every value term fitted and tested held-out
   twice, token odds from the peers' record, integrity strip, costed farm
   verdicts", 0.966767, dossier 780,687 bytes.
2. beni-1997 — "Token Radar v4: value and odds terms kept only if they pass
   two held-out tests, integrity strip, net-per-hour farm verdicts on 198
   rows, every one of 758 protocols accounted for", 1,350,131 bytes.
3. swift-orca-68-9468 — "Proper Eclipse", 1,271,885 bytes.
4. suroso-69 — "Fieldglass v11: …value and odds tested blind; costed 10-step
   farm plans", 513,700 bytes.
5. gentle-otter-27 — "Meridian v6.3: …3-signal ridge k=64 (WF x2.37) &
   Brier 0.199, Compare-3 + What-If dossier", 1,341,060 bytes.
6. meena1321 — "The Pre-Token Ledger", 1,524,240 bytes.
7. tzuhao-hung — "Token Launch Radar v10: …blind miss x3.37 vs starter x4.81,
   walk-forward x2.92, fitted odds", 442,886 bytes (leanest in the top 10).
8. jaym9x — "Pre-token radar v3b: fitted odds formula shown per row, held-out
   value model, costed farm plans, lean dossier", 588,388 bytes.
9. grid-pulse — "Pre-Token Radar v7: every detail view plots the protocol on
   the size curve beside its held-out peers… sliders re-run every verdict",
   753,203 bytes.
10. remajaremaspentil — "Token Launch Radar v2: fitted value + odds models,
    198-row board, evidence dashboard", 1,307,599 bytes.

Ranks 11–40 run 0.960454–0.963636; rank 40 (ginn) is 0.960454 — the screen
line for the final's place-40 cutoff sits near there. Winners iterate
(v2–v11): nobody tops the board on a first draft.

## Patterns that separate the winners

- **Fitted, blind-tested value + odds.** Every top entry fits its value
  model from the live-token peers and tests it held-out (and walk-forward),
  instead of hand-setting multipliers. Typical numbers: blind miss ×3.4–×4.8
  against a naive baseline near ×5.5; odds Brier 0.16–0.20.
- **An integrity strip.** A stated, applied rule for what counts as a launch
  candidate, with the excluded protocols listed and accounted for — all 758
  protocols accounted for somewhere, never silently dropped.
- **Costed farm plans with a verdict.** 8–10 concrete steps per protocol with
  gas and time, reduced to a net-per-hour verdict (FARM / THIN / SKIP) under
  a stated airdrop-share assumption.
- **A dashboard that is a tool, not a poster.** Compare-3, what-if sliders
  that re-price verdicts live, a model lab showing the fit and the tests,
  rank ranges (bootstrap), a detail view per protocol, sortable/filterable
  board. Dark themes are the norm.
- **Dossier size is not the decider.** Top-10 dossiers run 443 KB–1.52 MB;
  the leanest (tzuhao-hung, 443 KB) sits at #7, so size alone does not buy
  rank — but the tie-break is smaller dossier, then earlier receipt.
- **A public reference, not a top entry.** dev.to article by juseng111,
  "Patient Index" / radar-2: implied value = TVL × size multiple × growth ×
  maturity multipliers, 198 rows, Steakhouse Financial #1 at $313,890,156 on
  $2.75B TVL. Hand-set multipliers, not fitted — the thing to improve on.

## What this entry (Northstar Radar, peerfit-1) takes from the patterns

- Fitted value model (category median multiples, winsorised at the live 90th
  percentile, shrunk to global, tilted by the fitted log-log size slope) and
  fitted odds (logistic regression, placebo term fitted and rejected).
- Two blind tests, both beating the naive baseline: held-out miss ×4.39
  (n=25, baseline ×5.49), walk-forward miss ×3.89 (n=43), odds Brier 0.159
  (n=141).
- Integrity strip with all 758 protocols accounted for (194 ranked, 144 live
  with mcap, 272 token-no-mcap, 144 integrity set-aside, 4 family set-aside).
- 8-step costed farm plans, net/hour verdicts (FARM 83 / THIN 105 / SKIP 6)
  under a stated 0.1% airdrop share; per-chain gas table.
- Dashboard: KPI strip, integrity strip, top-14 cover table + log-log size
  curve, sortable/filterable 194-row board, detail drawer, Compare-3,
  What-If sliders, Model Lab, ledger, hash routing.
- Dossier 884,246 bytes — leaner than 8 of the top 10, which helps only on
  an exact tie.

## What it deliberately does differently from entry v1 ("Launch Radar")

- v1 priced implied value from the snapshot's own figures without a fitted
  model; v2 fits both models at runtime and tests them blind.
- v1's dashboard was 29,262 bytes with no integrity strip, no model lab, no
  compare, no what-if, no rank ranges; v2's is 61,825 bytes of source and
  still fits whole inside the 65,536-byte dossier text cap.
- v1's board was 200 rows; v2's is 194 (40 watchlist + 154 early finds) —
  the 6 fewer rows are protocols v2's integrity rule sets aside.
