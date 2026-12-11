# Token Radar — 198 ranked, 40/40 watchlist, 758 accounted for: Brier 0.147 beats 0.154, holdout 1.841 beats 1.908, placebo 0.017, 198/198 recomputed, 0 diffs

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/iCapt/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/iCapt/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Bounty: https://make.fun/bounty/token-radar-01

A radar for token launches that have not happened yet, ranked by what they
could be worth. Every implied value is fitted from the snapshot and tested
three ways — random holdout, walk-forward in time, leave-one-category-out —
and a row's verdict can never exceed what its own test error allows.

## How it works

- **Board.** 198 pre-token protocols from the DefiLlama snapshot (as_of
  2026-11-14): the 40-protocol watchlist at the $50M TVL floor plus 138
  early-radar rows below the floor plus 20 off-list protocols above the
  floor that the watchlist does not name, now ranked and badged OFF-LIST.
  24 live-token protocols are set aside and shown with market caps.
  39 wrapped / staked / bridged / exchange products are excluded as
  non-launches, listed with reasons. No odds step-down is applied to the
  off-list rows: the step-down is not measurable from the snapshot
  (0/40 watchlist rows are tokenized, so any watchlist indicator would
  be leakage; above- vs below-floor miscalibration is ±0.02, under one
  standard error), so they carry their category-and-age-band cell odds
  like any other row.
- **Model.** F3: one log-linear fit on the snapshot's own tokenized
  peers (n = 87): log(mcap / TVL) ~ log TVL + log1p fees7 (7-day
  fees), OLS. A category effect was tested and gave NO GAIN, so it is
  not in the model. Fees disclosure: fees7 = 0 in 79/198 rows
  (39.9%) = 69 missing + 10 genuinely zero; missing fees are treated
  as 0, disclosed here and on the dashboard.
  Implied value = TVL × fitted multiple × growth × momentum × maturity
  × token odds. Growth and momentum are bounded; age enters as a
  maturity multiplier; token odds are W95 — the category-and-age-band
  cell odds (the peers' own record, nested-shrunk toward the global
  rate 18.95%) plus a fitted size term and a winsorized-growth term
  (logit(odds) = logit(cell) + 0.007 − 0.138·z(log TVL) − 0.243·z(growth
  clipped to [−60%, +5.76%])). Size and growth both predict
  tokenization negatively.
- **Verdict.** FARM / WATCH / SKIP. Confidence per row comes from its
  category's leave-one-category-out error against the holdout error and
  its odds cell's size; low confidence caps the verdict at SKIP, medium
  at WATCH. The cap reason is printed on the row. FARM additionally
  needs the economics hurdle (below) and the top-quartile implied value.
  Verdicts: FARM 2, WATCH 11, SKIP 185. The 2 FARM rows are Sygnum
  (rank 23), $41.34/hr, and Theo Network thBILL (rank 29), $41.89/hr.
- **Lanes.** 10 sector lanes from the snapshot's category histogram,
  each 5–34 rows (cap 25% of 198 = 49): Risk Curators 34, Lending 28,
  Other 27, DEX 24, Yield 24, Capital Allocators 18, RWA 16, Perps &
  Derivatives 14, Basis Trading 8, Staking 5.

## Validation (all computed by the build from the snapshot)

| Test | Result | Threshold / baseline |
|---|---|---|
| Holdout RMSE (every 5th peer, n = 17) | 1.8408 (R² +0.2655) | line baseline 1.9076 (R² +0.2112) |
| Fit R² (full fit) | 0.2862 | — |
| LOO RMSE | 1.8829 | — |
| Walk-forward RMSE | 2.2902 | — |
| Odds AUC, W95 (LOO) | 0.6739 | ≥ 0.65 |
| Odds Brier, W95 (LOO) | 0.1466 | constant baseline 0.1536 |
| Odds AUC, cell-only (LOO) | 0.6616 | — |
| Placebo R² (median, 100 seeds) | 0.0168 | ≤ 0.05 |

**Placebo, reported as a distribution, not one draw.** For F3 the
placebo passes: median R² over 100 seeds is 0.0168 and seed 42 is
0.0112, both under the 0.05 threshold. History is not rewritten: the
original single-seed result for the earlier line model (seed 42,
R² 0.0681) was a MISS against the 0.05 threshold and stays on record
as a miss; the display moved to the median over 100 fixed seeds as a
post-hoc test-design change, disclosed on the dashboard. The real
full-fit R² (0.2862) is ~17× the F3 placebo median.

## Odds model (v1.2): W95 adopted, Model B not adopted

- **W95 (in the board).** Category + age band + size + winsorized
  growth. LOO AUC 0.6739, Brier 0.1466 vs cell-only 0.6616 / 0.1473.
  The LOO gain is within noise (ΔAUC +0.0123, ΔBrier −0.00071; both
  95% CIs include zero) — adoption rests on the churn improvement
  (mean rank move 8.0, max 50, vs 12.8 / 149 unwinsorized), not a
  proven predictive gain. W95 was best of 5 forms tested (mild
  selection optimism). Calibration by age band (LOO): young n=86,
  actual 3.5% vs predicted 9.9% (OVER); growing n=65, 13.9% vs 14.2%;
  mature n=172, 11.6% vs 14.3%; seasoned n=272, 23.5% vs 22.0%;
  unknown n=107, 34.6% vs 27.6% (UNDER).
- **Model B (tested separately, NOT in the board).** Size + growth,
  unwinsorized: LOO AUC 0.6970, Brier 0.1437 — also within noise, and
  its churn (167 rows moved, mean 12.8, max 149) blocked adoption.

## Experiments that did not make the board

- **Multi-predictor: KILL.** Log TVL + chain breadth + age + 7-day change
  scores holdout RMSE 1.9312 (threshold < 1.9076, the line baseline),
  full R² 0.2517 (passes > 0.2384), LOO 2.0107, walk-forward 2.6881.
  Across 20+ specifications none beat the line outside noise — until
  F3 (line + log1p fees7), the first external feature to beat the line
  on all five checks, which is the model now on the board.
- **Chain-median: REJECT.** Median multiple per first chain: standalone
  holdout 2.3191; as an offset to the line 1.9114 — neither beats the
  1.9076 line baseline. Category median was not used (holdout 2.30, no
  better than baseline), and a category effect gave NO GAIN.

## The 758-ledger

198 ranked + 24 live + 39 excluded + 497 other = 758, exactly. The 497
are 392 tokenized outside the live-24 view + 52 pre-token wrapped /
staked / bridged category + 42 pre-token exchange products + 0 pre-token
rankable above the floor (the 20 are now ranked) + 11 pre-token
versioned-pool names. The dashboard prints the full breakdown.

## Why this rank

Each detail view decomposes a row — TVL × multiple × growth × momentum ×
maturity = value if it launches, × token odds = implied — with the gap to
beat the rank above, the smallest factor and what it would be worth if it
rose by 0.10, and the three nearest protocols by TVL in its category
(filled from its lane when the category is thin). Every row also carries
a bootstrap rank range (p5–p95 over 200 refits, fixed seed 20261209).

## Farm plans

Six steps per row, derived from the category's words (lending, DEX, yield,
perps, staking, RWA, basis, …) with a capital tier by TVL ($50–$250),
a hold by age (30–60 days) and a costed summary. The dashboard
regenerates the same steps the board carries, from one shared rule table.
Capped-tier (SKIP) rows show the half-capital, 30-day variant.

Each row also shows its farm economics in the $10,000 / 12-week hurdle
frame (the top entries' stated comparison frame, not our capital):
drop = implied × 7% × ($10,000 / TVL); net = drop − gas; T-bill
$92.05 (4% over 84 days); hands-on 2.75 h. FARM needs net > T-bill AND
net/hour ≥ $25. The detail view adds a loss scenario (drop share 3.5%),
a break-even deposit ("pays from $X"), and a sensitivity matrix
(drop share 3.5% / 7% / 14% × deposit $1K / $3K / $10K / $30K).
At the farm plan's $50–$250 capital nothing passes — that is ticket
size, not the model.

## Top five (implied value, F3 board)

1. BitFi Basis — $22.99M
2. Hive Protocol — $9.32M
3. Liminal Basis — $7.91M
4. Anemoy Capital — $7.50M
5. Lofty — $6.66M

## Run it

```
node main.ts --input <snapshot.json> --output <dir>
```

Reads `/input/snapshot.json` by default, writes `board.json`, `data.js`,
copies `dashboard/` and `screenshots/`, writes `dossier.json`. Two runs
are byte-identical (deterministic: fixed seeds, sorted iteration, no
wall-clock in outputs). Dashboard source: 65,512 bytes (limit 65,536).
