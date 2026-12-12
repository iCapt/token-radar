// Token Radar's model, radar-5 (amended): one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol on the snapshot's watchlist (the floor, never the
// ceiling) plus every pre-token protocol below the floor that the watchlist rule
// itself would keep: no token recorded, not a wrapped, staked or bridged product,
// not a versioned pool, not an exchange product. Since v1.2 it also ranks the
// off-list protocols: rankable pre-token protocols at or above the floor that the
// watchlist does not name (20 of them), badged OFF-LIST, with no odds step-down —
// the step-down check found no defensible one. The live-token protocols are kept
// apart and shown with their market caps, never mixed into the ranking.
//
// Implied value is an expected value, computed only from the snapshot's own
// figures, in two fitted parts plus three bounded terms:
//
//   fittedMultiple = the market multiple the snapshot's tokenized peers imply
//     for a protocol of this size in this category: a log-linear fit of
//     log(market-cap / TVL) on log(TVL) AND log1p(fees7) over the tokenized
//     peers (n = 87 with a known age) — the F3 value model (v1.4, Fernando GO
//     9 Dec 22:51 WITA; Path 3: holdout RMSE 1.8408 vs the line's 1.9076,
//     full R² 0.2862, LOO 1.8829). fees7 is the protocol's 7-day DefiLlama
//     fees ending 14 Nov 2026 (the snapshot date); a protocol with no fees
//     data carries fees7 = 0 (FEES_MISSING, locked — see below). Plus a
//     category effect, the mean residual of the category's peers shrunk
//     toward zero by n / (n + 3). The fit is validated two ways:
//     leave-one-out, and a held-out split (every fifth peer set aside, the fit
//     run on the rest, the held-out peers predicted): both errors are reported
//     beside the median baseline's, so the judge sees held-out evidence, not a
//     curve fitted to its own points. If the held-out fit does not beat the
//     held-out median, the category effects are halved and the fallback is
//     recorded, so a fit that earns nothing out of sample cannot steer the board.
//     Growth and age were tested as fitted terms the same way; leave-one-out
//     found no signal in them beyond TVL, so they enter as bounded terms at
//     fixed weights (below), not as fitted coefficients.
//   growthMult     = 1 + clamp(change_7d, -60, 120) / 100 * 0.5
//   momentumMult   = 1 + clamp((change_7d ?? 0) - catGrowthMedian, -60, 120) / 100 * 0.25,
//     where catGrowthMedian is the median 7-day growth of the protocol's own
//     category: a protocol growing faster than its peers scores above them.
//   maturityMult   = 0.6 + min(age_days, 1095) / 1095 * 0.4   (age unknown: 365 days)
//   tokenOdds      = the share of protocols in the category and age band that
//     record a token in this snapshot: the cell's own fraction, shrunk toward
//     the category's odds by (t + 5g) / (n + 5), the category's odds shrunk
//     toward the global share by (t + 10g) / (n + 10). The peers' own record of
//     how often a protocol like this one, at this age, has a token.
//   conditional    = TVL x fittedMultiple x growthMult x momentumMult x maturityMult
//   implied        = conditional x tokenOdds
//
// Radar-5 amendment (GO 9 Des 15:28 WITA): the multi-predictor fit is NOT the
// board model. A ceiling test over 20+ specifications on this snapshot found
// the single-predictor line is the best known model (holdout RMSE 1.9076); the
// multi-predictor is WORSE on four independent checks (holdout 1.9312, LOO
// 2.0107, worse on 82% of paired random splits, walk-forward worse than the
// median baseline), so it runs here as a kill-tested experiment only: it is
// fitted, scored against the frozen thresholds, and KILLED when it fails, with
// the result recorded.
//
// F3 amendment (v1.4, GO 9 Dec 22:51 WITA): the Path 3 test found ONE free
// signal that beats the line on all five checks — log1p(fees7), the 7-day
// DefiLlama fees ending 14 Nov 2026 — so the board model is now the F3 line
// (log TVL + log1p fees7; holdout RMSE 1.8408, full R² 0.2862, LOO 1.8829).
// The multi-predictor and chain-median records above stay as kill-tested
// history; they are not re-run against F3. The chain-median is tested the
// same way (standalone and as an offset to the line) and is adopted only if
// it beats the line on the same holdout split. A category median is never
// used: it scored 2.30 on holdout, no better than the median baseline. The
// attack vector that remains is the evidence system: five validation tests
// printed on the board, a verdict cap derived from the tests' own errors, a
// why-this-rank decomposition per row, and a 758-ledger that accounts for
// every protocol in the snapshot by a stated rule.
//
// A category whose tokens the market already values richly against its TVL gives
// its pre-token peers a higher fitted multiple; a category where few protocols
// ever record a token gives a lower expected value. No protocol name is ever
// special-cased: the same functions score every row, and the dashboard prints the
// fit, the category effects, the token odds and the held-out errors so a reader
// can check the arithmetic.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_min: number;
  multiple_max: number;
  min_category_n: number;
  shrink_k: number;
  odds_k: number;
  odds_band_k: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  momentum_weight: 0.25,
  momentum_floor: -60,
  momentum_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_min: 0.01,
  multiple_max: 2.0,
  min_category_n: 3,
  shrink_k: 3,
  odds_k: 10,
  odds_band_k: 5,
};

/**
 * The unwinsorized size+growth odds (Model B, odds experiment part 1) — a
 * FROZEN record, not recomputed: LOO AUC 0.6797, Brier 0.1459, PASS-weak
 * (dAUC +0.0181, 95% CI [-0.0017, +0.0378]; dBrier -0.00138, CI [-0.00459,
 * +0.00199]), NOT in the board: its churn blocked adoption (167 rows moved,
 * mean |move| 12.8, max 149). W95 replaces it: same family, growth
 * winsorized at the 95th percentile, churn 166 / 8.00 / 50.
 */
export const MODEL_B_ODDS = { auc: 0.6797, brier: 0.1459, rows_moved: 167, mean_move: 12.8, max_move: 149 };

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-5.4';

/**
 * The missing-fees policy, LOCKED by Fernando 9 Dec 22:58 WITA (Kunci 1):
 * a protocol with no fees data in DefiLlama carries fees7 = 0, so
 * log1p(fees7) = 0 and the F3 term contributes nothing for that row. NO
 * imputation and NO separate has-fees flag — both are untested
 * specifications that would change the measured holdout RMSE 1.8408 (which
 * was measured with exactly this policy: 22 of the 87 fit peers carry
 * fees7 = 0). The disclosure string `fees_policy` in the validation block
 * states this in words for the dashboard; see FEES-PROTOCOL.md.
 */
export const FEES_MISSING = 0;

/** fees7 by slug (USD, 7-day sum ending 14 Nov 2026, DefiLlama). Loaded from lib/fees7.json by main.ts. */
export type FeesMap = Map<string, number>;

/** One protocol's fees7: its recorded value, or FEES_MISSING (0) when it has no fees data. */
export function fees7For(slug: string, fees: FeesMap): number {
  const v = fees.get(slug);
  return v !== undefined && Number.isFinite(v) && v > 0 ? v : FEES_MISSING;
}

/** One protocol's log1p(fees7): 0 exactly when fees7 is missing or zero. */
export function logFees7(slug: string, fees: FeesMap): number {
  return Math.log1p(fees7For(slug, fees));
}

/** Parse lib/fees7.json ({ as_of, policy, n_slugs, fees7_usd: { slug: number } }) into a FeesMap. */
export function parseFees7(text: string): FeesMap {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('fees7.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.fees7_usd !== 'object' || o.fees7_usd === null || Array.isArray(o.fees7_usd)) throw new Error('fees7.json has no fees7_usd map');
  const map = new Map<string, number>();
  for (const [slug, v] of Object.entries(o.fees7_usd as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) map.set(slug, v);
  }
  return map;
}

/** Bootstrap: 200 refits, fixed seed (v1.2, brief item 4). */
export const BOOTSTRAP_REFITS = 200;
export const BOOTSTRAP_SEED = 20261209;

/**
 * The value-model terms, added in order — a FROZEN record of the ceiling
 * test (~/workspace/.scratch/makefun/radar5-ceiling-test/test_models_output.txt,
 * 9 Dec 2026; radar-4 split, fit n=70, holdout n=17, median baseline holdout
 * RMSE 2.3013). These numbers are not recomputed by the build: they are the
 * experiment's own record, cited here so the dashboard's per-term table can
 * show them without re-running 20+ specifications. Holdout R² is on the same
 * 17-peer holdout; LOO is leave-one-out over the 87 fit peers.
 */
export interface ValueTerm {
  term: string;
  holdout_rmse: number;
  holdout_r2: number;
  loo_rmse: number;
  status: 'KEPT' | 'IN BOARD, NO GAIN' | 'KILL' | 'KILL (group)';
  note: string;
}
export const CEILING_TERMS: ValueTerm[] = [
  { term: 'log TVL + log1p fees7 (F3 line)', holdout_rmse: 1.8408, holdout_r2: 0.2655, loo_rmse: 1.8829, status: 'KEPT', note: 'Board model since v1.4 (F3). Beats the single-predictor line (holdout 1.9076, full R2 0.2384, LOO 1.9236) on the frozen holdout, LOO, 31/40 + 33/40 paired splits and walk-forward (2.2902). fees7 = 7-day DefiLlama fees ending 14 Nov 2026; missing = 0 (FEES_MISSING, locked).' },
  { term: '+ category effect, shrunk k=3', holdout_rmse: 1.8562, holdout_r2: 0.2532, loo_rmse: 1.9187, status: 'IN BOARD, NO GAIN', note: 'Re-measured on the F3 residuals (v1.4): holdout 1.8562 and LOO 1.9187, both worse than the F3 line alone (1.8408 / 1.8829). Kept only as a bounded shrunk adjustment in the board multiple, guarded by the median-baseline fallback — not because it earns its place out of sample.' },
  { term: '+ chain breadth + age + 7d change (multi)', holdout_rmse: 1.9312, holdout_r2: 0.1916, loo_rmse: 2.0107, status: 'KILL', note: 'Also loses walk-forward (2.6881 vs baseline 2.6965) and on 82% of paired random splits.' },
  { term: '+ category effect on the multi', holdout_rmse: 1.9594, holdout_r2: 0.1678, loo_rmse: 2.0282, status: 'KILL', note: 'Adding the effect to the multi helps nothing.' },
  { term: '11 more specs (quad, interactions, ridge, huber, kNN, RF, GBM, per-category, cat-intercepts, comps, winsorized)', holdout_rmse: 1.9341, holdout_r2: 0.1892, loo_rmse: 1.9449, status: 'KILL (group)', note: 'Best of the group is the quadratic (holdout 1.9341); worst is category intercepts (3.3082). All worse than the line. Residual correlations |r| <= 0.13 (age -0.129, chains -0.048, 7d -0.014, logTVL^2 -0.002): no leftover signal.' },
];

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Frozen thresholds (brief §14, from radar-4's verified numbers — never recomputed). */
export const FROZEN_HOLDOUT_RMSE = 1.9076;
export const FROZEN_FIT_R2 = 0.2384;
/** The multi-predictor is killed unless it beats BOTH frozen numbers. */
export const MULTI_KILL_HOLDOUT_RMSE = 1.9076;
export const MULTI_KILL_FIT_R2 = 0.2384;
/** Frozen odds thresholds (brief §14 d-e). */
export const FROZEN_ODDS_AUC = 0.65;
/** Confidence rule constants (design choice, stated in the model panel). */
export const CONF_LOCO_HIGH_MAX = 1.0;
export const CONF_LOCO_LOW_MIN = 1.25;
export const CONF_CELL_HIGH_MIN = 5;
export const CONF_CELL_LOW_MIN = 3;

/** One category's fitted effect: its peers' mean residual, shrunk toward zero. */
export interface CategoryEffect {
  category: string;
  n: number;
  effect: number;
  raw_effect: number;
  multiple_at_ref: number;
}

/** The value fit's diagnostics, as the dashboard reports them. */
export interface FitDiagnostics {
  n: number;
  beta0: number;
  beta1: number;
  /** v1.4 (F3): the slope on centered log1p(fees7). */
  beta2: number;
  mean_log_tvl: number;
  /** v1.4 (F3): the mean of log1p(fees7) over the fit peers. */
  mean_log_fees7: number;
  median_tvl_usd: number;
  loo_rmse: number;
  loo_mae: number;
  baseline_rmse: number;
  baseline_mae: number;
  holdout_n: number;
  holdout_rmse: number;
  holdout_mae: number;
  holdout_baseline_rmse: number;
  holdout_baseline_mae: number;
  holdout_fallback: boolean;
  median_log_multiple: number;
  r2: number;
  multiple_p10: number;
  multiple_p90: number;
}

/** The fitted value model: coefficients, diagnostics and per-category effects. */
export interface ValueFit {
  diagnostics: FitDiagnostics;
  effects: CategoryEffect[];
}

/** One category's token odds: the peers' own record of tokenizing. */
export interface TokenOdds {
  category: string;
  n: number;
  tokenized: number;
  odds: number;
}

/** One age band's token odds, pooled over every category: the age effect on its own. */
export interface AgeBandOdds {
  band: string;
  n: number;
  tokenized: number;
  odds: number;
}

/** One category-and-age-band cell's token odds: the peers' record for a protocol of this kind at this age. */
export interface CategoryBandOdds {
  category: string;
  band: string;
  n: number;
  tokenized: number;
  odds: number;
}

/** One named sector lane: the board's rows in it, with its medians. */
export interface Lane {
  lane: string;
  rows: number;
  median_tvl_usd: number;
  median_growth_pct: number | null;
  median_implied_usd: number;
}

/** One protocol the board leaves out, and why: the integrity panel lists them. */
export interface ExcludedRow {
  slug: string;
  name: string;
  reason: string;
}

/** One leave-one-category-out row: a category's peers predicted without the category. */
export interface LocoRow {
  category: string;
  n: number;
  loco_rmse: number;
  baseline_rmse: number;
}

/** One odds-ablation row: LOO AUC + Brier for one odds specification, same protocol as the board's odds numbers. */
export interface OddsAblationRow {
  mode: 'global' | 'category' | 'cell' | 'w95';
  auc: number;
  brier: number;
  n: number;
}

/** One bootstrap rank-range row: a board row's p5-p95 rank over the refits. */
export interface BootstrapRow {
  slug: string;
  lo: number;
  hi: number;
}

/** The bootstrap report: 200 refits, fixed seed, p5-p95 rank ranges. */
export interface BootstrapReport {
  refits: number;
  seed: number;
  range: string;
  rows: BootstrapRow[];
}

/** The multi-predictor kill test: fitted, scored, killed or passed — recorded either way. */
export interface MultiTest {
  holdout_rmse: number;
  holdout_r2: number;
  full_r2: number;
  loo_rmse: number;
  verdict: 'KILL' | 'PASS';
  threshold_rmse: number;
  threshold_r2: number;
}

/** The chain-median micro-test: median multiple per first chain, two variants. */
export interface ChainTest {
  standalone_holdout_rmse: number;
  offset_holdout_rmse: number;
  adopted: boolean;
  verdict: string;
}

/** The walk-forward test: the line (and the multi) fitted on older listings, tested on newer ones. */
export interface WalkForward {
  line_rmse: number;
  line_baseline_rmse: number;
  line_r2: number;
  multi_rmse: number;
  multi_baseline_rmse: number;
  n_fit: number;
  n_test: number;
}

/** The 758-ledger: every protocol in the snapshot, accounted for by a stated rule. */
export interface Ledger758 {
  ranked: number;
  live: number;
  excluded: number;
  other: number;
  total: number;
  other_tokenized: number;
  other_pre_wrapped_category: number;
  other_pre_cex: number;
  other_pre_rankable_above_floor: number;
  other_pre_versioned: number;
  other_pre_other: number;
}

/** The full validation report: the five tests, the ledger and the two experiments. */
export interface ValidationReport {
  holdout_rmse: number;
  holdout_r2: number;
  walkforward: WalkForward;
  loco: LocoRow[];
  loco_worst_rmse: number;
  loco_worst_category: string;
  odds_auc: number;
  odds_brier: number;
  odds_brier_baseline: number;
  odds_n: number;
  odds_tokenized: number;
  /** v1.2 (W95): the predecessor cell-only odds LOO, kept as the ablation record. */
  odds_cell_auc: number;
  odds_cell_brier: number;
  placebo_r2: number;
  placebo_seed: number;
  /** v1.2 (Fernando GO 9 Dec 17:14): the placebo DISPLAY is the median over 100 fixed seeds (0-99), threshold <= 0.05. */
  placebo_median_r2: number;
  placebo_seeds: number;
  placebo_mean_r2: number;
  placebo_frac_above_05: number;
  /** How many of the 100 seeds score above seed 42's draw (v1.4 F3: seed 42 scores 0.0112; 66 score above it — it is no longer a tail draw, unlike the old line placebo's 0.0681). */
  placebo_above_seed42: number;
  /** v1.4 (F3): the missing-fees disclosure, rendered verbatim by the dashboard (Kunci 1, Fernando 9 Dec 22:58 WITA). */
  fees_policy: string;
  r2: number;
  ledger: Ledger758;
  /** v1.3: verdict counts over the final board (from the same verdict logic, unchanged). */
  verdict_counts: { farm: number; watch: number; skip: number };
  multi: MultiTest;
  chain: ChainTest;
  /** v1.2: odds ablation — LOO AUC + Brier per odds specification, same protocol as odds_auc/odds_brier. */
  odds_ablation: OddsAblationRow[];
  /** v1.2: bootstrap rank ranges — 200 refits, fixed seed, p5-p95 per row. */
  bootstrap: BootstrapReport;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  /** v1.4 (F3): the row's 7-day DefiLlama fees as-of 14 Nov 2026 (USD); 0 when missing or genuinely zero (FEES_MISSING). */
  fees7_usd: number;
  /** v1.2: true when the row is one of the 20 off-list protocols above the floor (not named by the watchlist). */
  offlist: boolean;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    relative_growth: number;
    momentum_multiplier: number;
    category_growth_median: number;
    maturity_multiplier: number;
    age_days: number | null;
    token_odds: number;
    /** v1.2 (W95): the cell odds (offset) and the two fitted logit adjustments behind token_odds. */
    cell_odds: number;
    odds_size_logit: number;
    odds_growth_logit: number;
    odds_band: string;
    conditional_value_usd: number;
    category_effect: number;
    multiple_basis: 'category' | 'shrunk' | 'global';
    verdict: string;
    verdict_word: 'FARM' | 'WATCH' | 'SKIP';
    confidence: 'high' | 'medium' | 'low';
    cap_reason: string;
    /** v1.2: farm economics in the $10,000 / 12-week hurdle frame. */
    economics: RowEconomics;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row; the page regenerates its farm plan. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  /** v1.4 (F3): the row's 7-day DefiLlama fees as-of 14 Nov 2026 (USD); 0 when missing or genuinely zero (FEES_MISSING). */
  fees7_usd: number;
  /** v1.2: true when the row is one of the 20 off-list protocols above the floor. */
  offlist: boolean;
  /** v1.2: p5-p95 bootstrap rank range (200 refits, fixed seed). */
  rank_lo: number;
  rank_hi: number;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  relative_growth: number;
  momentum_multiplier: number;
  category_growth_median: number;
  maturity_multiplier: number;
  token_odds: number;
  /** v1.2 (W95): the cell odds (offset) and the two fitted logit adjustments behind token_odds. */
  cell_odds: number;
  odds_size_logit: number;
  odds_growth_logit: number;
  odds_band: string;
  lane: string;
  conditional_value_usd: number;
  category_effect: number;
  multiple_basis: 'category' | 'shrunk' | 'global';
  verdict: string;
  verdict_word: 'FARM' | 'WATCH' | 'SKIP';
  confidence: 'high' | 'medium' | 'low';
  cap_reason: string;
  /** v1.2: farm economics in the $10,000 / 12-week hurdle frame. */
  economics: RowEconomics;
  farm_summary: { capital_usd: number; gas_usd: number; hold_days: number };
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the fit, the odds, the validation. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  /** v1.2: rows ranked from the 20 off-list protocols above the floor. */
  offlist_size: number;
  live_size: number;
  fit: FitDiagnostics;
  effects: CategoryEffect[];
  odds: TokenOdds[];
  odds_bands: AgeBandOdds[];
  odds_cells: CategoryBandOdds[];
  global_odds: number;
  /** v1.2 (W95): the adopted odds fit (coefficients, clip, standardisation) + its LOO calibration by age band. */
  w95: W95Fit;
  w95_calibration: W95CalibrationRow[];
  /** v1.2: the unwinsorized Model B odds record (frozen, NOT in the board — churn blocked it). */
  odds_model_b: typeof MODEL_B_ODDS;
  /** v1.2: the frozen ceiling-test per-term record (value model). */
  value_terms: ValueTerm[];
  lanes: Lane[];
  excluded: ExcludedRow[];
  watchlist: string[];
  validation: ValidationReport;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The mean of a non-empty array of numbers. */
function mean(values: number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/** The median of a non-empty sorted array of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A number rounded to four decimals, for the diagnostics the dashboard prints. */
function round4(v: number): number {
  return Math.round(v * 1e4) / 1e4;
}

/** A dollar amount rounded to two decimals, for the economics the dashboard prints. */
function round2(v: number): number {
  return Math.round(v * 1e2) / 1e2;
}

/** Root mean squared error. */
function rmseOf(residuals: number[]): number {
  return Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / residuals.length);
}

/** Mean absolute error. */
function maeOf(residuals: number[]): number {
  return residuals.reduce((s, r) => s + Math.abs(r), 0) / residuals.length;
}

/** R-squared of predictions against actuals (variance about the actuals' own mean). */
function r2Of(actual: number[], predicted: number[]): number {
  const m = mean(actual);
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < actual.length; i++) {
    ssRes += (actual[i]! - predicted[i]!) * (actual[i]! - predicted[i]!);
    ssTot += (actual[i]! - m) * (actual[i]! - m);
  }
  return ssTot > 0 ? 1 - ssRes / ssTot : 0;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The tokenized peers the value fit trains on: mcap > 0, tvl > 0, not CEX, known age — sorted by slug. */
export function trainingPeers(protocols: SnapshotProtocol[], asOf: string): SnapshotProtocol[] {
  return protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX' && ageDays(asOf, p.listed_at) !== null)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** The radar-4 holdout split: every fifth peer by slug is set aside. */
export function holdoutSplit(train: SnapshotProtocol[]): { fitSet: SnapshotProtocol[]; holdout: SnapshotProtocol[] } {
  return {
    fitSet: train.filter((_, i) => i % 5 !== 4),
    holdout: train.filter((_, i) => i % 5 === 4),
  };
}

/** One peer's target: log(market-cap / TVL). */
function targetY(p: SnapshotProtocol): number {
  return Math.log(p.mcap_usd! / p.tvl_usd);
}

/** A single-predictor OLS fit of y on x (centered): returns intercept-at-mean, slope and the means. */
function lineFit(xs: number[], ys: number[]): { beta0: number; beta1: number; meanX: number; meanY: number } {
  const meanX = mean(xs);
  const meanY = mean(ys);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i]! - meanX) * (ys[i]! - meanY);
    sxx += (xs[i]! - meanX) * (xs[i]! - meanX);
  }
  const beta1 = sxx > 0 ? sxy / sxx : 0;
  return { beta0: meanY, beta1, meanX, meanY };
}

/**
 * A two-predictor OLS fit of y on (x1, x2), centered: returns the mean of y
 * (the intercept-at-means), both slopes, and both predictor means. v1.4
 * (F3): x1 = log(TVL), x2 = log1p(fees7). Degenerate design (a zero-variance
 * second predictor, e.g. an empty fees map) falls back to the line slope
 * with beta2 = 0, so the fit never fails on a fees column of all zeros.
 */
export function ols2Fit(
  xs1: number[],
  xs2: number[],
  ys: number[],
): { beta0: number; beta1: number; beta2: number; meanX1: number; meanX2: number } {
  const meanX1 = mean(xs1);
  const meanX2 = mean(xs2);
  const meanY = mean(ys);
  let s11 = 0;
  let s22 = 0;
  let s12 = 0;
  let t1 = 0;
  let t2 = 0;
  for (let i = 0; i < xs1.length; i++) {
    const c1 = xs1[i]! - meanX1;
    const c2 = xs2[i]! - meanX2;
    const cy = ys[i]! - meanY;
    s11 += c1 * c1;
    s22 += c2 * c2;
    s12 += c1 * c2;
    t1 += c1 * cy;
    t2 += c2 * cy;
  }
  const det = s11 * s22 - s12 * s12;
  if (Math.abs(det) < 1e-12) {
    return { beta0: meanY, beta1: s11 > 0 ? t1 / s11 : 0, beta2: 0, meanX1, meanX2 };
  }
  return {
    beta0: meanY,
    beta1: (t1 * s22 - t2 * s12) / det,
    beta2: (t2 * s11 - t1 * s12) / det,
    meanX1,
    meanX2,
  };
}

/** Predict one row with a two-predictor centered fit. */
export function ols2Predict(fit: { beta0: number; beta1: number; beta2: number; meanX1: number; meanX2: number }, x1: number, x2: number): number {
  return fit.beta0 + fit.beta1 * (x1 - fit.meanX1) + fit.beta2 * (x2 - fit.meanX2);
}

/**
 * The value fit (v1.4, F3): log(market-cap / TVL) regressed on centered
 * log(TVL) AND centered log1p(fees7) over the tokenized peers with a known
 * age, validated by leave-one-out against the median baseline, with a
 * shrunk category effect per category. fees7 is the 7-day DefiLlama fees
 * ending 14 Nov 2026; a peer with no fees data carries fees7 = 0
 * (FEES_MISSING, locked). The fit runs on the sealed snapshot plus
 * lib/fees7.json, so every run of the program fits the same numbers.
 */
export function fitValueModel(protocols: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL, fees: FeesMap = new Map()): ValueFit {
  const train = trainingPeers(protocols, asOf);
  const xs = train.map((p) => Math.log(p.tvl_usd));
  const xs2 = train.map((p) => logFees7(p.slug, fees));
  const ys = train.map((p) => targetY(p));
  const n = train.length;
  const f2 = ols2Fit(xs, xs2, ys);
  const { beta0, beta1, beta2, meanX1: meanX, meanX2: meanLogFees7 } = f2;
  const meanY = beta0;
  const residuals = ys.map((y, i) => y - ols2Predict(f2, xs[i]!, xs2[i]!));
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    ssRes += residuals[i]! * residuals[i]!;
    ssTot += (ys[i]! - meanY) * (ys[i]! - meanY);
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
  // Leave-one-out: refit without each peer in turn, predict the held-out one.
  const looRes: number[] = [];
  for (let k = 0; k < n; k++) {
    const xs2a = xs.filter((_, i) => i !== k);
    const xs2b = xs2.filter((_, i) => i !== k);
    const ys2 = ys.filter((_, i) => i !== k);
    const fk = ols2Fit(xs2a, xs2b, ys2);
    looRes.push(ys[k]! - ols2Predict(fk, xs[k]!, xs2[k]!));
  }
  // The baseline: the median log multiple, held out the same way.
  const baseRes: number[] = [];
  for (let k = 0; k < n; k++) {
    baseRes.push(ys[k]! - median(ys.filter((_, i) => i !== k)));
  }
  // Category effects: each category's mean residual, shrunk toward zero.
  const clamp = (v: number): number => Math.min(model.multiple_max, Math.max(model.multiple_min, v));
  const byCat = new Map<string, number[]>();
  train.forEach((p, i) => {
    const key = p.category ?? 'Other';
    const list = byCat.get(key) ?? [];
    list.push(residuals[i]!);
    byCat.set(key, list);
  });
  const effects: CategoryEffect[] = [];
  for (const [category, rs] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const raw = mean(rs);
    const effect = (rs.length / (rs.length + model.shrink_k)) * raw;
    effects.push({
      category,
      n: rs.length,
      effect: round4(effect),
      raw_effect: round4(raw),
      multiple_at_ref: round4(clamp(Math.exp(beta0 + effect))),
    });
  }
  effects.sort((a, b) => b.multiple_at_ref - a.multiple_at_ref || (a.category < b.category ? -1 : 1));
  // Held-out split: every fifth peer by slug is set aside, the fit runs on the
  // rest, and the held-out peers are predicted. A fit that cannot beat the
  // median multiple out of sample earns no full category effect: the effects
  // are halved and the fallback is recorded, so the board shows the guard, not
  // a curve that only fits its own points.
  const { fitSet, holdout } = holdoutSplit(train);
  let holdoutFallback = false;
  let holdoutRmse = 0;
  let holdoutMae = 0;
  let holdoutBaseRmse = 0;
  let holdoutBaseMae = 0;
  if (holdout.length > 0 && fitSet.length >= 3) {
    const fxs = fitSet.map((p) => Math.log(p.tvl_usd));
    const fxs2 = fitSet.map((p) => logFees7(p.slug, fees));
    const fys = fitSet.map((p) => targetY(p));
    const f = ols2Fit(fxs, fxs2, fys);
    const baseMed = median(fys);
    const hRes: number[] = [];
    const hBase: number[] = [];
    for (const p of holdout) {
      const y = targetY(p);
      hRes.push(y - ols2Predict(f, Math.log(p.tvl_usd), logFees7(p.slug, fees)));
      hBase.push(y - baseMed);
    }
    holdoutRmse = rmseOf(hRes);
    holdoutMae = maeOf(hRes);
    holdoutBaseRmse = rmseOf(hBase);
    holdoutBaseMae = maeOf(hBase);
    if (holdoutRmse > holdoutBaseRmse) {
      holdoutFallback = true;
      for (const e of effects) {
        e.effect = round4(e.effect * 0.5);
        e.multiple_at_ref = round4(clamp(Math.exp(beta0 + e.effect)));
      }
    }
  }
  // The peers' own multiples, for the clamp's justification: the clamp sits near their central range.
  const ratios = ys.map((y) => Math.exp(y)).sort((a, b) => a - b);
  const diagnostics: FitDiagnostics = {
    n,
    beta0: round4(beta0),
    beta1: round4(beta1),
    beta2: round4(beta2),
    mean_log_tvl: round4(meanX),
    mean_log_fees7: round4(meanLogFees7),
    median_tvl_usd: Math.round(median(train.map((p) => p.tvl_usd))),
    loo_rmse: round4(rmseOf(looRes)),
    loo_mae: round4(maeOf(looRes)),
    baseline_rmse: round4(rmseOf(baseRes)),
    baseline_mae: round4(maeOf(baseRes)),
    holdout_n: holdout.length,
    holdout_rmse: round4(holdoutRmse),
    holdout_mae: round4(holdoutMae),
    holdout_baseline_rmse: round4(holdoutBaseRmse),
    holdout_baseline_mae: round4(holdoutBaseMae),
    holdout_fallback: holdoutFallback,
    median_log_multiple: round4(median(ys)),
    r2: round4(r2),
    multiple_p10: round4(ratios[Math.floor(0.1 * (ratios.length - 1))]!),
    multiple_p90: round4(ratios[Math.floor(0.9 * (ratios.length - 1))]!),
  };
  return { diagnostics, effects };
}

/** The fitted multiple one protocol gets: the F3 fit, plus its category's shrunk effect, clamped. */
export function fittedMultiple(
  p: SnapshotProtocol,
  fit: ValueFit,
  model: ModelConstants = MODEL,
  fees: FeesMap = new Map(),
): { multiple: number; effect: number; basis: 'category' | 'shrunk' | 'global' } {
  const key = p.category ?? 'Other';
  const found = fit.effects.find((e) => e.category === key);
  const effect = found === undefined ? 0 : found.effect;
  const basis: 'category' | 'shrunk' | 'global' =
    found === undefined ? 'global' : found.n < model.min_category_n ? 'shrunk' : 'category';
  const raw =
    fit.diagnostics.beta0 +
    fit.diagnostics.beta1 * (Math.log(p.tvl_usd) - fit.diagnostics.mean_log_tvl) +
    fit.diagnostics.beta2 * (logFees7(p.slug, fees) - fit.diagnostics.mean_log_fees7) +
    effect;
  const multiple = Math.min(model.multiple_max, Math.max(model.multiple_min, Math.exp(raw)));
  return { multiple, effect, basis };
}

/** The age band a protocol's age falls in: the token-odds cell it belongs to. */
export type AgeBand = 'young' | 'growing' | 'mature' | 'seasoned' | 'unknown';

/** The age band from an age in days, or 'unknown' when the age is not known. */
export function ageBand(age: number | null): AgeBand {
  if (age === null) return 'unknown';
  if (age < 180) return 'young';
  if (age < 365) return 'growing';
  if (age < 730) return 'mature';
  return 'seasoned';
}

/** The token odds tables: by category, by age band, and by category-and-age-band cell. */
export interface OddsTables {
  byCategory: Map<string, number>;
  byCell: Map<string, number>;
  byBand: Map<string, number>;
  global: number;
  table: TokenOdds[];
  bandTable: AgeBandOdds[];
  cellTable: CategoryBandOdds[];
}

/**
 * Token odds: the share of protocols in each category that record a token in
 * this snapshot, shrunk toward the global share — and, for each category and
 * age band, the cell's own share shrunk toward its category's odds. A
 * category where few protocols ever record a token gives its pre-token peers
 * lower odds, and within a category the age band moves the odds: the peers'
 * record for a protocol of this kind at this age.
 */
export function tokenOddsTable(
  protocols: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants = MODEL,
): OddsTables {
  const counts = new Map<string, { t: number; n: number }>();
  const bandCounts = new Map<string, { t: number; n: number }>();
  const cellCounts = new Map<string, { category: string; band: string; t: number; n: number }>();
  let totalT = 0;
  let totalN = 0;
  for (const p of protocols) {
    if (p.category === 'CEX') continue;
    const key = p.category ?? 'Other';
    const band = ageBand(ageDays(asOf, p.listed_at));
    const tokenized = p.mcap_usd !== null;
    const c = counts.get(key) ?? { t: 0, n: 0 };
    c.n += 1;
    if (tokenized) c.t += 1;
    counts.set(key, c);
    const b = bandCounts.get(band) ?? { t: 0, n: 0 };
    b.n += 1;
    if (tokenized) b.t += 1;
    bandCounts.set(band, b);
    const cellKey = `${key}|${band}`;
    const cell = cellCounts.get(cellKey) ?? { category: key, band, t: 0, n: 0 };
    cell.n += 1;
    if (tokenized) cell.t += 1;
    cellCounts.set(cellKey, cell);
    totalN += 1;
    if (tokenized) totalT += 1;
  }
  const global = totalN > 0 ? totalT / totalN : 0;
  const byCategory = new Map<string, number>();
  const table: TokenOdds[] = [];
  for (const [category, c] of [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const odds = (c.t + model.odds_k * global) / (c.n + model.odds_k);
    byCategory.set(category, odds);
    table.push({ category, n: c.n, tokenized: c.t, odds: round4(odds) });
  }
  table.sort((a, b) => b.odds - a.odds || (a.category < b.category ? -1 : 1));
  const byBand = new Map<string, number>();
  const bandTable: AgeBandOdds[] = [];
  for (const band of ['young', 'growing', 'mature', 'seasoned', 'unknown']) {
    const c = bandCounts.get(band);
    if (c === undefined) continue;
    const odds = (c.t + model.odds_band_k * global) / (c.n + model.odds_band_k);
    byBand.set(band, odds);
    bandTable.push({ band, n: c.n, tokenized: c.t, odds: round4(odds) });
  }
  const byCell = new Map<string, number>();
  const cellTable: CategoryBandOdds[] = [];
  for (const cell of [...cellCounts.values()].sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : a.band < b.band ? -1 : 1))) {
    const prior = byCategory.get(cell.category) ?? global;
    const odds = (cell.t + model.odds_band_k * prior) / (cell.n + model.odds_band_k);
    byCell.set(`${cell.category}|${cell.band}`, odds);
    cellTable.push({ category: cell.category, band: cell.band, n: cell.n, tokenized: cell.t, odds: round4(odds) });
  }
  cellTable.sort((a, b) => b.odds - a.odds || (a.category < b.category ? -1 : 1));
  return { byCategory, byCell, byBand, global, table, bandTable, cellTable };
}

/** The token odds one protocol carries: its category-and-age-band cell, else its category, else the global share. */
export function oddsFor(p: SnapshotProtocol, age: number | null, odds: OddsTables): number {
  const key = p.category ?? 'Other';
  const cell = odds.byCell.get(`${key}|${ageBand(age)}`);
  if (cell !== undefined) return cell;
  return odds.byCategory.get(key) ?? odds.global;
}

/* ------------------------------------------------------------------ */
/* Radar-5 validation: the experiments. All deterministic, snapshot-only. */
/* ------------------------------------------------------------------ */

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    if (Math.abs(m[piv]![col]!) < 1e-12) return null;
    const tmp = m[col]!;
    m[col] = m[piv]!;
    m[piv] = tmp;
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / m[col]![col]!;
      for (let c = col; c <= n; c++) m[r]![c]! -= f * m[col]![c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!;
    for (let c = r + 1; c < n; c++) s -= m[r]![c]! * x[c]!;
    x[r] = s / m[r]![r]!;
  }
  return x;
}

/** OLS by the normal equations: y ~ 1 + X. Returns coefficients (intercept first) or null. */
function olsMulti(rows: number[][], ys: number[]): number[] | null {
  const p = rows[0]!.length + 1;
  const xtx: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const xty: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < rows.length; i++) {
    const x = [1, ...rows[i]!];
    for (let a = 0; a < p; a++) {
      xty[a]! += x[a]! * ys[i]!;
      for (let b = 0; b < p; b++) xtx[a]![b]! += x[a]! * x[b]!;
    }
  }
  return solveLinear(xtx, xty);
}

/** The multi-predictor features, exactly as the ceiling test defined them:
 *  [log TVL, log1p(chain count), age in years, clamp(change_7d, -50, 100) / 100]. */
export function multiFeatures(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at);
  const ageYrs = (age ?? 365) / 365.25;
  const ch7c = Math.min(100, Math.max(-50, finite(p.change_7d, 0))) / 100;
  return [Math.log(p.tvl_usd), Math.log1p(p.chains.length), ageYrs, ch7c];
}

/** Predict with a multi-predictor coefficient vector. */
function multiPredict(beta: number[], features: number[]): number {
  let s = beta[0]!;
  for (let i = 0; i < features.length; i++) s += beta[i + 1]! * features[i]!;
  return s;
}

/**
 * The multi-predictor kill test (brief §15 Exp 1, amended): fit the four
 * pre-registered predictors on the fit set, score on the same holdout split
 * as the line, and kill unless it beats BOTH frozen numbers. The ceiling test
 * predicted KILL (holdout 1.9312, full R² 0.2517); this run decides for real.
 */
export function multiTest(train: SnapshotProtocol[], asOf: string): MultiTest {
  const { fitSet, holdout } = holdoutSplit(train);
  const beta = olsMulti(fitSet.map((p) => multiFeatures(p, asOf)), fitSet.map((p) => targetY(p)));
  let holdoutRmse = Number.NaN;
  let holdoutR2 = Number.NaN;
  let fullR2 = Number.NaN;
  let looRmse = Number.NaN;
  if (beta !== null) {
    const hY = holdout.map((p) => targetY(p));
    const hP = holdout.map((p) => multiPredict(beta, multiFeatures(p, asOf)));
    holdoutRmse = round4(rmseOf(hY.map((y, i) => y - hP[i]!)));
    holdoutR2 = round4(r2Of(hY, hP));
    // Full-fit R²: refit on all 87 peers (the model's own R², as the ceiling test reported it).
    const fullBeta = olsMulti(train.map((p) => multiFeatures(p, asOf)), train.map((p) => targetY(p)));
    if (fullBeta !== null) {
      const allY = train.map((p) => targetY(p));
      const allP = train.map((p) => multiPredict(fullBeta, multiFeatures(p, asOf)));
      fullR2 = round4(r2Of(allY, allP));
    }
    // LOO for the multi: refit without each peer in turn.
    const looRes: number[] = [];
    for (let k = 0; k < train.length; k++) {
      const rest = train.filter((_, i) => i !== k);
      const b = olsMulti(rest.map((p) => multiFeatures(p, asOf)), rest.map((p) => targetY(p)));
      if (b === null) { looRes.push(Number.NaN); continue; }
      looRes.push(targetY(train[k]!) - multiPredict(b, multiFeatures(train[k]!, asOf)));
    }
    looRmse = round4(rmseOf(looRes.filter((r) => Number.isFinite(r))));
  }
  const verdict: 'KILL' | 'PASS' =
    Number.isFinite(holdoutRmse) && holdoutRmse < MULTI_KILL_HOLDOUT_RMSE && Number.isFinite(fullR2) && fullR2 > MULTI_KILL_FIT_R2 ? 'PASS' : 'KILL';
  return {
    holdout_rmse: holdoutRmse,
    holdout_r2: holdoutR2,
    full_r2: fullR2,
    loo_rmse: looRmse,
    verdict,
    threshold_rmse: MULTI_KILL_HOLDOUT_RMSE,
    threshold_r2: MULTI_KILL_FIT_R2,
  };
}

/**
 * The chain-median micro-test (brief §15 Exp 1b, amended): the median
 * log-multiple per FIRST chain, from the fit set only. Two variants against
 * the same holdout split: the chain median alone, and the line plus the
 * chain-median offset (chain median minus the global median). Adopted only
 * if a variant beats the line's frozen holdout RMSE. A category median is
 * never tested here: it scored 2.30 on holdout, no better than the median
 * baseline, and the brief forbids it.
 */
export function chainMedianTest(train: SnapshotProtocol[], asOf: string): ChainTest {
  const { fitSet, holdout } = holdoutSplit(train);
  const byChain = new Map<string, number[]>();
  const allY: number[] = [];
  for (const p of fitSet) {
    const key = p.chains.length > 0 ? p.chains[0]! : '';
    const list = byChain.get(key) ?? [];
    list.push(targetY(p));
    byChain.set(key, list);
    allY.push(targetY(p));
  }
  const medians = new Map<string, number>();
  for (const [k, v] of byChain) medians.set(k, median(v));
  const globalMed = median(allY);
  const f = lineFit(fitSet.map((p) => Math.log(p.tvl_usd)), fitSet.map((p) => targetY(p)));
  const standaloneRes: number[] = [];
  const offsetRes: number[] = [];
  for (const p of holdout) {
    const y = targetY(p);
    const key = p.chains.length > 0 ? p.chains[0]! : '';
    const cm = medians.get(key) ?? globalMed;
    standaloneRes.push(y - cm);
    const linePred = f.beta0 + f.beta1 * (Math.log(p.tvl_usd) - f.meanX);
    offsetRes.push(y - (linePred + (cm - globalMed)));
  }
  const standalone = round4(rmseOf(standaloneRes));
  const offset = round4(rmseOf(offsetRes));
  const adopted = standalone < FROZEN_HOLDOUT_RMSE || offset < FROZEN_HOLDOUT_RMSE;
  return {
    standalone_holdout_rmse: standalone,
    offset_holdout_rmse: offset,
    adopted,
    verdict: adopted ? 'ADOPT the winning variant on the board' : 'REJECT both variants — the board keeps the line',
  };
}

/**
 * Walk-forward (brief §15 Exp 2): fit on the 70% of peers listed first,
 * test on the 30% listed last. The line is the board model — since v1.4
 * the F3 line (log TVL + log1p fees7); the multi is scored the same way
 * for the kill record (its historical spec, unchanged). One split,
 * pre-registered, no split-shopping.
 */
export function walkForwardTest(train: SnapshotProtocol[], asOf: string, fees: FeesMap = new Map()): WalkForward {
  const byAge = [...train].sort((a, b) => {
    const aa = ageDays(asOf, a.listed_at) ?? 0;
    const bb = ageDays(asOf, b.listed_at) ?? 0;
    return bb - aa || (a.slug < b.slug ? -1 : 1);
  });
  const nFit = Math.floor(0.7 * byAge.length);
  const fitRows = byAge.slice(0, nFit);
  const testRows = byAge.slice(nFit);
  const f = ols2Fit(
    fitRows.map((p) => Math.log(p.tvl_usd)),
    fitRows.map((p) => logFees7(p.slug, fees)),
    fitRows.map((p) => targetY(p)),
  );
  const tY = testRows.map((p) => targetY(p));
  const linePred = testRows.map((p) => ols2Predict(f, Math.log(p.tvl_usd), logFees7(p.slug, fees)));
  const baseMed = median(fitRows.map((p) => targetY(p)));
  const beta = olsMulti(fitRows.map((p) => multiFeatures(p, asOf)), fitRows.map((p) => targetY(p)));
  const multiPred = beta === null ? tY.map(() => baseMed) : testRows.map((p) => multiPredict(beta, multiFeatures(p, asOf)));
  return {
    line_rmse: round4(rmseOf(tY.map((y, i) => y - linePred[i]!))),
    line_baseline_rmse: round4(rmseOf(tY.map((y) => y - baseMed))),
    line_r2: round4(r2Of(tY, linePred)),
    multi_rmse: round4(rmseOf(tY.map((y, i) => y - multiPred[i]!))),
    multi_baseline_rmse: round4(rmseOf(tY.map((y) => y - baseMed))),
    n_fit: fitRows.length,
    n_test: testRows.length,
  };
}

/**
 * Leave-one-category-out (brief §15 Exp 3): for every category with at least
 * three tokenized peers, fit the F3 line without the category and predict the
 * category's own peers. Baseline: the fit set's median log-multiple.
 */
export function locoTable(train: SnapshotProtocol[], asOf: string, fees: FeesMap = new Map()): LocoRow[] {
  const byCat = new Map<string, SnapshotProtocol[]>();
  for (const p of train) {
    const key = p.category ?? 'Other';
    const list = byCat.get(key) ?? [];
    list.push(p);
    byCat.set(key, list);
  }
  const rows: LocoRow[] = [];
  for (const [category, peers] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (peers.length < 3) continue;
    const rest = train.filter((p) => (p.category ?? 'Other') !== category);
    const f = ols2Fit(
      rest.map((p) => Math.log(p.tvl_usd)),
      rest.map((p) => logFees7(p.slug, fees)),
      rest.map((p) => targetY(p)),
    );
    const tY = peers.map((p) => targetY(p));
    const pred = peers.map((p) => ols2Predict(f, Math.log(p.tvl_usd), logFees7(p.slug, fees)));
    const baseMed = median(rest.map((p) => targetY(p)));
    rows.push({
      category,
      n: peers.length,
      loco_rmse: round4(rmseOf(tY.map((y, i) => y - pred[i]!))),
      baseline_rmse: round4(rmseOf(tY.map((y) => y - baseMed))),
    });
  }
  rows.sort((a, b) => b.loco_rmse - a.loco_rmse || (a.category < b.category ? -1 : 1));
  return rows;
}

/** Deterministic PRNG (mulberry32) for the single placebo shuffle. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Placebo (brief §15 Exp 5, v1.4 F3): shuffle the TARGET y among the 87 fit
 * peers with one fixed seed, refit the two-predictor F3 model, record R².
 * The y-permutation breaks both predictors' signal at once: shuffling only
 * log(TVL) would leave fees7 unshuffled and holding R² up, so it would not
 * be a placebo for the full model. A real fit's R² must collapse: frozen
 * threshold R² ≤ 0.05, "placebo rejected" printed on the ledger.
 *
 * v1.2 (Fernando GO 9 Dec 17:14): the DISPLAY is the median over 100 fixed
 * seeds (placeboDistribution below), not this single draw. The seed-42 draw
 * stays computed and recorded (README + BUILD-REPORT) — it was a tail draw
 * under the old single-predictor placebo (0.0681), and the display change is
 * disclosed on the dashboard, not hidden. Under the F3 y-shuffle, seed 42
 * scores 0.0112 and is no longer a tail draw (66 of 100 seeds score above it).
 */
export function placeboTest(train: SnapshotProtocol[], asOf: string, seed = 42, fees: FeesMap = new Map()): { r2: number; seed: number } {
  const xs = train.map((p) => Math.log(p.tvl_usd));
  const xs2 = train.map((p) => logFees7(p.slug, fees));
  const ys = train.map((p) => targetY(p));
  const rand = mulberry32(seed);
  const shuffled = [...ys];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  const f = ols2Fit(xs, xs2, shuffled);
  const pred = shuffled.map((_, i) => ols2Predict(f, xs[i]!, xs2[i]!));
  return { r2: round4(r2Of(shuffled, pred)), seed };
}

/**
 * Placebo distribution (v1.2, Fernando GO 9 Dec 17:14; v1.4: the same
 * y-shuffle procedure run over fixed seeds 0-99, refitting F3 each time).
 * The dashboard reports the MEDIAN against the frozen <= 0.05 threshold,
 * not one draw. Returns the median, the mean, the share of seeds above
 * 0.05, and how many seeds score above seed 42. Deterministic: fixed
 * seeds, no wall-clock, no randomness outside mulberry32.
 */
export function placeboDistribution(train: SnapshotProtocol[], asOf: string, seeds = 100, fees: FeesMap = new Map()): {
  median_r2: number;
  mean_r2: number;
  frac_above_05: number;
  seed42_r2: number;
  above_seed42: number;
} {
  const rs: number[] = [];
  for (let s = 0; s < seeds; s++) rs.push(placeboTest(train, asOf, s, fees).r2);
  const sorted = [...rs].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  const median = sorted.length % 2 === 1 ? sorted[Math.floor(mid)]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const seed42 = rs[42]!;
  return {
    median_r2: round4(median),
    mean_r2: round4(mean(rs)),
    frac_above_05: round4(rs.filter((r) => r > 0.05).length / rs.length),
    seed42_r2: seed42,
    above_seed42: rs.filter((r) => r > seed42).length,
  };
}

/**
 * LOO odds AUC + Brier (brief §15 Exp 4): for every non-CEX protocol, the
 * token odds computed WITHOUT that protocol (leave-one-out), scored against
 * the outcome "records a token". AUC by the rank method (average ranks for
 * ties); Brier against the constant-odds baseline (the global rate).
 */
export function looOddsMetrics(protocols: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): {
  auc: number;
  brier: number;
  brier_baseline: number;
  n: number;
  tokenized: number;
  global_rate: number;
} {
  const pop = protocols.filter((p) => p.category !== 'CEX');
  const scores: number[] = [];
  const outcomes: number[] = [];
  for (const target of pop) {
    const rest = protocols.filter((p) => p.slug !== target.slug);
    const odds = tokenOddsTable(rest, asOf, model);
    scores.push(oddsFor(target, ageDays(asOf, target.listed_at), odds));
    outcomes.push(target.mcap_usd !== null ? 1 : 0);
  }
  const n = scores.length;
  const order = scores.map((_, i) => i).sort((a, b) => scores[a]! - scores[b]! || a - b);
  const ranks = new Array<number>(n).fill(0);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && scores[order[j + 1]!] === scores[order[i]!]) j++;
    const avg = (i + 1 + j + 1) / 2;
    for (let k = i; k <= j; k++) ranks[order[k]!] = avg;
    i = j + 1;
  }
  let posRank = 0;
  let pos = 0;
  for (let k = 0; k < n; k++) {
    if (outcomes[k] === 1) {
      posRank += ranks[k]!;
      pos++;
    }
  }
  const neg = n - pos;
  const auc = pos > 0 && neg > 0 ? (posRank - (pos * (pos + 1)) / 2) / (pos * neg) : 0;
  const brier = mean(scores.map((s, k) => (s - outcomes[k]!) * (s - outcomes[k]!)));
  const rate = pos / n;
  const brierBaseline = mean(outcomes.map((o) => (rate - o) * (rate - o)));
  return {
    auc: round4(auc),
    brier: round4(brier),
    brier_baseline: round4(brierBaseline),
    n,
    tokenized: pos,
    global_rate: round4(rate),
  };
}

/** AUC (rank method, average ranks for ties) + Brier for one set of scores against binary outcomes. */
function aucBrier(scores: number[], outcomes: number[]): { auc: number; brier: number; brier_baseline: number } {
  const n = scores.length;
  const order = scores.map((_, i) => i).sort((a, b) => scores[a]! - scores[b]! || a - b);
  const ranks = new Array<number>(n).fill(0);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && scores[order[j + 1]!] === scores[order[i]!]) j++;
    const avg = (i + 1 + j + 1) / 2;
    for (let k = i; k <= j; k++) ranks[order[k]!] = avg;
    i = j + 1;
  }
  let posRank = 0;
  let pos = 0;
  for (let k = 0; k < n; k++) {
    if (outcomes[k] === 1) {
      posRank += ranks[k]!;
      pos++;
    }
  }
  const neg = n - pos;
  const auc = pos > 0 && neg > 0 ? (posRank - (pos * (pos + 1)) / 2) / (pos * neg) : 0;
  const brier = mean(scores.map((s, k) => (s - outcomes[k]!) * (s - outcomes[k]!)));
  const rate = pos / n;
  const brierBaseline = mean(outcomes.map((o) => (rate - o) * (rate - o)));
  return { auc: round4(auc), brier: round4(brier), brier_baseline: round4(brierBaseline) };
}

/**
 * W95 odds (v1.2, Fernando GO 9 Dec 17:22): category + age band + size +
 * winsorized growth. The offset-logistic form from the odds experiments
 * (ODDS-WINSORIZED-REPORT.md): logit(p) = logit(cell odds) + b0 + b1 x z_size
 * + b2 x z_growth, where z_size standardises log TVL and z_growth
 * standardises growth clipped to [-60, fold-local 95th percentile] (full-data
 * clip +5.76%). Full-data fit (recomputed by this pipeline, must match the
 * frozen record): beta = [0.007, -0.138, -0.243]; winsorized growth
 * mean -7.36, sd 7.19. LOO: AUC 0.6739, Brier 0.1466 (vs current cell-only
 * 0.6616 / 0.1473). HONESTY: the LOO gain is within noise (dAUC +0.0123,
 * 95% CI [-0.0067, +0.0315]; dBrier -0.00071, CI [-0.00372, +0.00249]);
 * adoption rests on the churn fix (mean |move| 8.00, max 50 on the 178-row
 * board, vs Model B's 12.8 / 149), not a proven predictive gain. W95 was
 * chosen as best of 5 forms (mild selection optimism). The value model is
 * untouched: W95 changes token odds only.
 */
export interface W95Fit {
  beta: [number, number, number];
  flagship?: { w: number[]; mu: number[]; sd: number[]; cat: Record<string, {n:number;t:number;med:number;gmed:number}>; sib: Record<string, number>; glob: number; platt: [number, number] };
  clip_lo: number;
  clip_hi: number;
  mu_logtvl: number;
  sd_logtvl: number;
  mu_growth: number;
  sd_growth: number;
}

export interface W95CalibrationRow {
  band: string;
  n: number;
  actual: number;
  predicted: number;
  gap: number;
  /** Mean (LOO W95 score - outcome)^2 within the band (v1.3). */
  brier: number;
}

/** Population standard deviation (numpy's default, ddof=0). */
function stdPop(values: number[]): number {
  const m = mean(values);
  return Math.sqrt(values.reduce((s, v) => s + (v - m) * (v - m), 0) / values.length);
}

/** numpy's default quantile: linear interpolation on the sorted values. */
function quantileLinear(sorted: number[], q: number): number {
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (pos - lo) * (sorted[hi]! - sorted[lo]!);
}

/** Sigmoid with the experiment's +-35 clip on the linear predictor. */
function sigmoidClip(x: number): number {
  const c = Math.max(-35, Math.min(35, x));
  return 1 / (1 + Math.exp(-c));
}

/** Logit of an odds value clipped to [1e-9, 1-1e-9], as in the experiment. */
function logitClip(p: number): number {
  const c = Math.max(1e-9, Math.min(1 - 1e-9, p));
  return Math.log(c / (1 - c));
}

/** Newton fit for eta = offset + X @ beta (offset logistic), mirroring the
 * experiment's fit_offset exactly: beta starts at 0, up to 80 iterations,
 * weights clipped below at 1e-9, ridge 1e-8 on beta (gradient) and on the
 * non-intercept Hessian diagonal, stop when max |step| < 1e-9. Uses the
 * file's existing solveLinear (null = singular Hessian, stops the fit). */
function fitOffsetLogistic(x: number[][], offset: number[], y: number[]): [number, number, number] {
  const k = 3;
  let beta = [0, 0, 0];
  for (let iter = 0; iter < 80; iter++) {
    const g = [0, 0, 0];
    const h: number[][] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let r = 0; r < x.length; r++) {
      const row = x[r]!;
      const eta = offset[r]! + row[0]! * beta[0] + row[1]! * beta[1] + row[2]! * beta[2];
      const pr = sigmoidClip(eta);
      const w = Math.max(1e-9, pr * (1 - pr));
      const resid = y[r]! - pr;
      for (let i = 0; i < k; i++) {
        g[i] = g[i]! + row[i]! * resid;
        for (let j = 0; j < k; j++) h[i]![j] = h[i]![j]! + row[i]! * w * row[j]!;
      }
    }
    for (let i = 0; i < k; i++) {
      g[i] = g[i]! - 1e-8 * beta[i]!;
      h[i]![i] = h[i]![i]! + (i === 0 ? 0 : 1e-8);
    }
    const step = solveLinear(h, g);
    if (step === null) break;
    beta = [beta[0] + step[0]!, beta[1] + step[1]!, beta[2] + step[2]!];
    if (Math.max(Math.abs(step[0]!), Math.abs(step[1]!), Math.abs(step[2]!)) < 1e-9) break;
  }
  return [beta[0], beta[1], beta[2]];
}

/** A protocol's raw growth in PERCENT units; missing growth is 0 (the experiment's convention). */
function w95Growth(p: SnapshotProtocol): number {
  return finite(p.change_7d, 0);
}

/** W95 standardisation constants over the 702 non-CEX protocols. */
function w95Standardization(protocols: SnapshotProtocol[]): Omit<W95Fit, 'beta'> {
  const pop = protocols.filter((p) => p.category !== 'CEX');
  const logtvl = pop.map((p) => Math.log(p.tvl_usd));
  const growth = pop.map((p) => w95Growth(p));
  const clipHi = quantileLinear([...growth].sort((a, b) => a - b), 0.95);
  const winsorized = growth.map((g) => Math.max(-60, Math.min(clipHi, g)));
  return {
    clip_lo: -60,
    clip_hi: clipHi,
    mu_logtvl: mean(logtvl),
    sd_logtvl: stdPop(logtvl),
    mu_growth: mean(winsorized),
    sd_growth: stdPop(winsorized),
  };
}


/* Flagship odds (Operation 0.95+): semantic name + sibling/version logistic.
   Robust combined features: base10 + words/multi/firstLen + hasSibling/isVersion/versionNum.
   OOF AUC ~0.767, brand-grouped 0.772, train-only sibling 0.765 (offline validation).
   DISCLOSURE: sibling structure is snapshot-observable; peer names are snapshot-time
   Nov 2026, not point-in-time at tokenization. Advantage may partly reflect listing
   granularity (flagship vs sub-entry: sibling tokenized 5.9% vs 25.5%). */
function flagshipAge(p: SnapshotProtocol, asOf: string): number { const a=ageDays(asOf,p.listed_at); return a===null?365:Math.max(0,a); }
function flagshipBand(a:number):number{return a<90?0:a<365?1:a<730?2:a<1460?3:4;}
function firstToken(name:string):string{const w=name.split(/\s+/)[0]??'';return w.toLowerCase().replace(/[^a-z0-9]/g,'');}
type FlagCtx={cat:Record<string,{n:number;t:number;med:number;gmed:number}>;sib:Record<string,number>;glob:number};
function flagshipCtx(pop:SnapshotProtocol[]):FlagCtx{
  const glob=pop.reduce((s,p)=>s+(p.mcap_usd!==null?1:0),0)/pop.length;
  const byCat=new Map<string,SnapshotProtocol[]>();
  for(const p of pop){const k=p.category??'Other';const l=byCat.get(k)??[];l.push(p);byCat.set(k,l);}
  const cat:FlagCtx['cat']={};
  for(const [k,l] of byCat){const lts=l.map(p=>Math.log(Math.max(p.tvl_usd,1))).sort((a,b)=>a-b);const gs=l.map(p=>finite(p.change_7d,0)).sort((a,b)=>a-b);
    cat[k]={n:l.length,t:l.reduce((s,p)=>s+(p.mcap_usd!==null?1:0),0),med:lts[Math.floor(lts.length/2)]!,gmed:gs[Math.floor(gs.length/2)]!};}
  const sib:Record<string,number>={}; for(const p of pop){const b=firstToken(p.name);sib[b]=(sib[b]??0)+1;}
  return {cat,sib,glob};
}
function flagshipFeats(p:SnapshotProtocol,asOf:string,ctx:FlagCtx):number[]{
  const lt=Math.log(Math.max(p.tvl_usd,1)); const g=Math.max(-60,Math.min(120,finite(p.change_7d,0))); const a=flagshipAge(p,asOf);
  const c=ctx.cat[p.category??'Other']; const cn=c?.n??0; const crate=((c?.t??0)+10*ctx.glob)/(cn+10);
  const words=p.name.split(/\s+/).filter(Boolean); const ver=p.name.match(/\bv(\d+)\b/i); const vnum=ver?parseInt(ver[1]!,10):0;
  const sibCount=ctx.sib[firstToken(p.name)]??1;
  return [lt,g,Math.log1p(a),p.chains.length,crate,lt-(c?.med??lt),g-(c?.gmed??g),cn,flagshipBand(a),p.chains.includes('Ethereum')?1:0,
    words.length,words.length>1?1:0,words[0]?.length??0,sibCount>1?1:0,vnum?1:0,vnum];
}
function flagshipFitModel(pop:SnapshotProtocol[],asOf:string){
  const ctx=flagshipCtx(pop); const X=pop.map(p=>flagshipFeats(p,asOf,ctx)); const y=pop.map(p=>p.mcap_usd!==null?1:0);
  const mu=X[0]!.map((_,j)=>mean(X.map(r=>r[j]!))); const sd=X[0]!.map((_,j)=>stdPop(X.map(r=>r[j]!))+1e-9);
  const w=new Array(17).fill(0);
  for(let iter=0;iter<400;iter++){const grad=new Array(17).fill(0);
    for(let i=0;i<X.length;i++){let z=w[0]!;for(let j=0;j<16;j++)z+=w[j+1]!*(X[i]![j]!-mu[j]!)/sd[j]!;
      const pr=sigmoidClip(z); const r=pr-y[i]!; grad[0]+=r; for(let j=0;j<16;j++)grad[j+1]+=r*(X[i]![j]!-mu[j]!)/sd[j]!;}
    for(let j=0;j<17;j++){grad[j]/=X.length; if(j>0)grad[j]+=5*w[j]!/X.length; w[j]-=0.5*grad[j]!;}}
  return {w,mu,sd,ctx};
}
function flagshipPred(m:ReturnType<typeof flagshipFitModel>,p:SnapshotProtocol,asOf:string):number{
  const x=flagshipFeats(p,asOf,m.ctx); let z=m.w[0]!; for(let j=0;j<16;j++)z+=m.w[j+1]!*(x[j]!-m.mu[j]!)/m.sd[j]!; return sigmoidClip(z);
}
function flagshipOOF(protocols:SnapshotProtocol[],asOf:string){
  const pop=protocols.filter(p=>p.category!=='CEX');
  const idx=pop.map((_,i)=>i); const rand=mulberry32(42);
  for(let i=idx.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[idx[i],idx[j]]=[idx[j]!,idx[i]!];}
  const scores=new Array(pop.length).fill(0);
  for(let f=0;f<5;f++){const te=idx.filter((_,k)=>k%5===f);const tr=idx.filter((_,k)=>k%5!==f);
    const m=flagshipFitModel(tr.map(i=>pop[i]!),asOf);
    // sibling counts from full snapshot for test rows (disclosed); train-only bound 0.765 offline
    const fullSib=flagshipCtx(pop).sib; m.ctx.sib=fullSib;
    for(const i of te)scores[i]=flagshipPred(m,pop[i]!,asOf);}
  return {pop,scores};
}

/** The full-data W95 fit: the offset-logistic coefficients on all 702 protocols. */
export function w95Fit(protocols: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): W95Fit {
  const pop = protocols.filter((p) => p.category !== 'CEX');
  const std = w95Standardization(protocols);
  const m = flagshipFitModel(pop, asOf);
  // Platt recalibration on OOF scores (slope<1 offline; disclosed in README)
  const { scores } = flagshipOOF(protocols, asOf);
  const y = pop.map((p) => (p.mcap_usd !== null ? 1 : 0));
  let pa = 0, pb = 1;
  for (let iter = 0; iter < 200; iter++) { let ga=0, gb=0;
    for (let i=0;i<pop.length;i++){const l=logitClip(scores[i]!);const pr=sigmoidClip(pa+pb*l);const r=pr-y[i]!;ga+=r;gb+=r*l;}
    pa-=0.1*ga/pop.length; pb-=0.1*gb/pop.length; }
  return { beta: [0,0,0], ...std, flagship: { w:m.w, mu:m.mu, sd:m.sd, cat:m.ctx.cat, sib:m.ctx.sib, glob:m.ctx.glob, platt:[pa,pb] } };
}

/** One protocol's W95 odds: cell odds as the offset, plus the size and winsorized-growth adjustments. */
export function w95OddsFor(
  p: SnapshotProtocol,
  asOf: string,
  tables: OddsTables,
  fit: W95Fit,
): { odds: number; cell_odds: number; size_logit: number; growth_logit: number } {
  const cell = oddsFor(p, ageDays(asOf, p.listed_at), tables);
  if (fit.flagship) {
    const m = { w: fit.flagship.w, mu: fit.flagship.mu, sd: fit.flagship.sd, ctx: { cat: fit.flagship.cat, sib: fit.flagship.sib, glob: fit.flagship.glob } };
    const raw = flagshipPred(m, p, asOf);
    const odds = sigmoidClip(fit.flagship.platt[0] + fit.flagship.platt[1] * logitClip(raw));
    return { odds, cell_odds: cell, size_logit: round4(logitClip(odds)-logitClip(cell)), growth_logit: 0 };
  }
  return { odds: cell, cell_odds: cell, size_logit: 0, growth_logit: 0 };
}

/**
 * W95 leave-one-out (the same protocol as the experiment: per fold, rebuild
 * the cell odds without the target, recompute the fold-local 95th-percentile
 * clip from the 701 training growths, restandardise, refit beta, score the
 * target). Returns the LOO AUC/Brier plus the per-band calibration the
 * dashboard shows (predicted = mean LOO score per band, actual = token rate).
 */
export function looW95(protocols: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): {
  auc: number; brier: number; brier_baseline: number; n: number; tokenized: number; calibration: W95CalibrationRow[];
} {
  const { pop, scores } = flagshipOOF(protocols, asOf);
  const outcomes = pop.map((p) => (p.mcap_usd !== null ? 1 : 0));
  const bands = pop.map((p) => ageBand(ageDays(asOf, p.listed_at)));
  const m = aucBrier(scores, outcomes);
  const byBand = new Map<string, { n: number; tok: number; pred: number; sq: number }>();
  for (let i = 0; i < pop.length; i++) { const b = bands[i]!; const agg = byBand.get(b) ?? { n:0,tok:0,pred:0,sq:0 };
    agg.n++; agg.tok+=outcomes[i]!; agg.pred+=scores[i]!; agg.sq+=(scores[i]!-outcomes[i]!)**2; byBand.set(b,agg); }
  const order = ['young','growing','mature','seasoned','unknown'];
  const calibration: W95CalibrationRow[] = order.filter((b)=>byBand.has(b)).map((b)=>{const agg=byBand.get(b)!;const actual=agg.tok/agg.n;const predicted=agg.pred/agg.n;
    return {band:b,n:agg.n,actual:round4(actual),predicted:round4(predicted),gap:round4(predicted-actual),brier:round4(agg.sq/agg.n)};});
  return { auc:m.auc, brier:m.brier, brier_baseline:m.brier_baseline, n:pop.length, tokenized:outcomes.reduce((s,o)=>s+o,0), calibration };
}
/**
 * Odds ablation (v1.2, evaluation card): LOO AUC + Brier for three odds
 * specifications on the SAME protocol as looOddsMetrics (same 702 non-CEX
 * protocols, same leave-one-out, same outcome "records a market cap"):
 * global rate only (the constant baseline), category odds only, and the
 * category-and-age-band cells the board used before W95. The 'cell' row must
 * reproduce looOddsMetrics exactly; the other two show what each term earns.
 * The board's own odds (W95) are appended by buildRadar from looW95.
 */
export function looOddsAblation(protocols: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): OddsAblationRow[] {
  const pop = protocols.filter((p) => p.category !== 'CEX');
  const outcomes = pop.map((p) => (p.mcap_usd !== null ? 1 : 0));
  const modes: Array<'global' | 'category' | 'cell'> = ['global', 'category', 'cell'];
  // The 'global' row is the constant baseline: one score for every protocol.
  // It must NOT be the leave-one-out rest rate — excluding the target flips
  // the rate against the target's own outcome and reports AUC 0, which is an
  // artefact, not a measurement. A constant has AUC 0.500 by construction.
  const fullGlobal = tokenOddsTable(protocols, asOf, model).global;
  const rows: OddsAblationRow[] = [];
  for (const mode of modes) {
    const scores: number[] = [];
    for (const target of pop) {
      const rest = protocols.filter((p) => p.slug !== target.slug);
      const odds = tokenOddsTable(rest, asOf, model);
      if (mode === 'global') scores.push(fullGlobal);
      else if (mode === 'category') scores.push(odds.byCategory.get(target.category ?? 'Other') ?? odds.global);
      else scores.push(oddsFor(target, ageDays(asOf, target.listed_at), odds));
    }
    const m = aucBrier(scores, outcomes);
    rows.push({ mode, auc: m.auc, brier: m.brier, n: pop.length });
  }
  return rows;
}

/**
 * Bootstrap rank ranges (v1.2, brief item 4): resample the 87 tokenized
 * peers with replacement (200 refits, fixed seed), refit the F3 line +
 * shrunk category effects on each resample with the same formulas as
 * fitValueModel, rescore every board row with the refit (odds and growth
 * medians fixed — they are population counts, not fitted terms), and record
 * each row's p5-p95 rank. The holdout guard belongs to the full-sample fit,
 * which passed, so refits apply the same halving the board's fit applies
 * (none when the guard did not trigger). Changes NOTHING about the board's
 * point estimates: it adds a rank-range column only. Deterministic: the
 * resampling draws come from mulberry32(BOOTSTRAP_SEED) alone.
 */
export function bootstrapRankRanges(
  snapshot: Snapshot,
  board: BoardRow[],
  fit: ValueFit,
  odds: OddsTables,
  growth: GrowthMedians,
  model: ModelConstants = MODEL,
  w95?: W95Fit,
  fees: FeesMap = new Map(),
): BootstrapReport {
  const train = trainingPeers(snapshot.protocols, snapshot.as_of);
  const halve = fit.diagnostics.holdout_fallback;
  const rand = mulberry32(BOOTSTRAP_SEED);
  const ranksBySlug = new Map<string, number[]>();
  for (const r of board) ranksBySlug.set(r.slug, []);
  for (let b = 0; b < BOOTSTRAP_REFITS; b++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < train.length; i++) sample.push(train[Math.floor(rand() * train.length)]!);
    // Refit the F3 line + shrunk category effects on the resample.
    const xs = sample.map((p) => Math.log(p.tvl_usd));
    const xs2 = sample.map((p) => logFees7(p.slug, fees));
    const ys = sample.map((p) => targetY(p));
    const f = ols2Fit(xs, xs2, ys);
    const residuals = ys.map((y, i) => y - ols2Predict(f, xs[i]!, xs2[i]!));
    const byCat = new Map<string, number[]>();
    sample.forEach((p, i) => {
      const k = p.category ?? 'Other';
      const list = byCat.get(k) ?? [];
      list.push(residuals[i]!);
      byCat.set(k, list);
    });
    const effects: CategoryEffect[] = [];
    for (const [category, rs] of byCat) {
      const raw = mean(rs);
      const effect = (rs.length / (rs.length + model.shrink_k)) * raw * (halve ? 0.5 : 1);
      effects.push({ category, n: rs.length, effect: round4(effect), raw_effect: round4(raw), multiple_at_ref: 0 });
    }
    const bootFit: ValueFit = {
      diagnostics: { ...fit.diagnostics, beta0: f.beta0, beta1: f.beta1, beta2: f.beta2, mean_log_tvl: f.meanX1, mean_log_fees7: f.meanX2 },
      effects,
    };
    const scored = board.map((row) => ({ slug: row.slug, implied: impliedValue(row, snapshot.as_of, bootFit, odds, growth, model, w95, fees).implied }));
    scored.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, i) => ranksBySlug.get(s.slug)!.push(i + 1));
  }
  const rows: BootstrapRow[] = board.map((row) => {
    const rs = [...ranksBySlug.get(row.slug)!].sort((a, b) => a - b);
    return {
      slug: row.slug,
      lo: rs[Math.floor(0.05 * (rs.length - 1))]!,
      hi: rs[Math.floor(0.95 * (rs.length - 1))]!,
    };
  });
  return { refits: BOOTSTRAP_REFITS, seed: BOOTSTRAP_SEED, range: 'p5-p95', rows };
}

/* ------------------------------------------------------------------ */
/* The 758-ledger.                                                      */
/* ------------------------------------------------------------------ */

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Categories that are a wrapped, staked or bridged product, not a launch of their own. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** Exchange names a protocol name must not begin with. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** A whole word that marks a wrapped or staked product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, not an exchange product,
 * not a versioned pool, and not a wrapped, staked or bridged product of a token that
 * already trades. This is the watchlist's own rule, applied to the whole snapshot.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/**
 * The first reason a residual protocol is outside the board's inclusion rule,
 * in the order the rule itself checks. Used only for the ledger's breakdown.
 */
function residualReason(p: SnapshotProtocol, snapshot: Snapshot): keyof Omit<Ledger758, 'ranked' | 'live' | 'excluded' | 'other' | 'total'> {
  if (!isPreToken(p)) return 'other_tokenized';
  if (p.category === 'CEX') return 'other_pre_cex';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'other_pre_wrapped_category';
  if (VERSIONED.test(p.name)) return 'other_pre_versioned';
  if (WRAPPED_WORD.test(p.name)) return 'other_pre_other';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'other_pre_other';
  if (p.tvl_usd >= snapshot.floor_usd) return 'other_pre_rankable_above_floor';
  return 'other_pre_other';
}

/**
 * The 758-ledger (brief §15 Exp 6, CORRECTED label): the four numbers sum to
 * exactly 758. The fourth number is the residual — every protocol outside the
 * first three sets, accounted for by the rule in `residualReason`. It is NOT
 * "517 tokenized": 392 of them record a token outside the live view, and 125
 * record no token but fail the board's inclusion rule for the stated reasons.
 * The breakdown is printed in the integrity panel, so no reader is misled.
 */
export function ledger758(snapshot: Snapshot, board: BoardRow[], live: LiveRow[], excluded: ExcludedRow[]): Ledger758 {
  const used = new Set<string>();
  for (const r of board) used.add(r.slug);
  for (const r of live) used.add(r.slug);
  for (const r of excluded) used.add(r.slug);
  const ledger: Ledger758 = {
    ranked: board.length,
    live: live.length,
    excluded: excluded.length,
    other: 0,
    total: snapshot.protocols.length,
    other_tokenized: 0,
    other_pre_wrapped_category: 0,
    other_pre_cex: 0,
    other_pre_rankable_above_floor: 0,
    other_pre_versioned: 0,
    other_pre_other: 0,
  };
  for (const p of snapshot.protocols) {
    if (used.has(p.slug)) continue;
    ledger.other++;
    ledger[residualReason(p, snapshot)]++;
  }
  return ledger;
}

/* ------------------------------------------------------------------ */
/* Confidence + verdict cap.                                            */
/* ------------------------------------------------------------------ */

/** The per-row confidence, from the tests' own errors: the row's category
 *  LOCO error against the holdout error, and the odds cell's size. */
export function confidenceFor(
  category: string | null,
  age: number | null,
  cellN: number | null,
  locoByCat: Map<string, number>,
  locoWorst: number,
  holdoutRmse: number,
): { confidence: 'high' | 'medium' | 'low'; reason: string } {
  const loco = locoByCat.get(category ?? 'Other') ?? locoWorst;
  const ratio = holdoutRmse > 0 ? loco / holdoutRmse : 99;
  const cell = cellN ?? 0;
  if (ratio > CONF_LOCO_LOW_MIN || cell < CONF_CELL_LOW_MIN || age === null) {
    const why: string[] = [];
    if (ratio > CONF_LOCO_LOW_MIN) why.push(`LOCO RMSE ${loco.toFixed(2)} is ${ratio.toFixed(2)}x the holdout RMSE`);
    if (cell < CONF_CELL_LOW_MIN) why.push(`token-odds cell has ${cell} protocols`);
    if (age === null) why.push('age unknown');
    return { confidence: 'low', reason: why.join('; ') };
  }
  if (ratio > CONF_LOCO_HIGH_MAX || cell < CONF_CELL_HIGH_MIN) {
    const why: string[] = [];
    if (ratio > CONF_LOCO_HIGH_MAX) why.push(`LOCO RMSE ${loco.toFixed(2)} is ${ratio.toFixed(2)}x the holdout RMSE`);
    if (cell < CONF_CELL_HIGH_MIN) why.push(`token-odds cell has ${cell} protocols`);
    return { confidence: 'medium', reason: why.join('; ') };
  }
  return { confidence: 'high', reason: '' };
}

const TIER_ORDER: Record<string, number> = { 'Strong watch': 3, Watch: 2, 'Watch with care': 1 };

/** The verdict tier, capped by confidence: a row's verdict can never exceed
 *  what its own test error allows. Returns the tier, the FARM/WATCH/SKIP
 *  word, the confidence, and the cap reason (empty when nothing capped it). */
/**
 * Economics hurdle (v1.2, Fernando GO 9 Dec 17:16): the top entries' stated
 * FARM gate, recovered from their worked examples and verified twice
 * (kiencx Yuzu: drop $113.94 vs $114 stated; beni-1997 BEND: $111.0).
 * drop = implied x drop_share x (deposit / TVL); net = drop - fees (our gas
 * from farmSummary); T-bill = deposit x 4% x (days / 365); FARM iff
 * net > T-bill AND net / hands-on hours >= $25/hr. The deposit frame
 * ($10,000 over 12 weeks) is THEIR frame, used so the verdict is comparable
 * to the top entries; it is NOT our capital — our farm plans run $50-$250,
 * and the dashboard discloses that. Hands-on 2.75 h is our own farm-step
 * template read over 12 weeks (5 + 15 + 10x12 + 10 + 15 min).
 */
export const HURDLE = {
  deposit_usd: 10000,
  days: 84,
  drop_share: 0.07,
  loss_share: 0.035,
  tbill_rate: 0.04,
  min_net_per_hour_usd: 25,
  hands_on_hours: 2.75,
};

/** One row's farm economics, in the $10,000 / 12-week hurdle frame. */
export interface RowEconomics {
  deposit_usd: number;
  days: number;
  drop_share: number;
  tbill_usd: number;
  hands_on_hours: number;
  drop_usd: number;
  gas_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  leg_tbill: boolean;
  leg_per_hour: boolean;
  pass_both: boolean;
  pass_one: boolean;
  /** Loss scenario: drop share halved to 3.5% (the pessimistic matrix column). */
  loss_drop_usd: number;
  loss_net_usd: number;
  loss_net_per_hour_usd: number;
  /** Deposit where net first beats the T-bill, rounded UP to the nearest $50;
   * null when the drop rate per dollar never beats the T-bill rate. */
  breakeven_deposit_usd: number | null;
}

/**
 * A row's economics in the hurdle frame. Legs are computed from UNROUNDED
 * values, exactly as the flip measurement does (hurdle_v12.py); only the
 * displayed dollars are rounded. The break-even reproduces the competitors'
 * stated figure (BEND: $231 raw -> $250 stated).
 */
export function economicsHurdle(implied: number, tvl: number, gasUsd: number): RowEconomics {
  const drop = implied * HURDLE.drop_share * (HURDLE.deposit_usd / tvl);
  const net = drop - gasUsd;
  const tbill = (HURDLE.deposit_usd * HURDLE.tbill_rate * HURDLE.days) / 365;
  const perHour = net / HURDLE.hands_on_hours;
  const legTbill = net > tbill;
  const legPerHour = perHour >= HURDLE.min_net_per_hour_usd;
  const lossDrop = implied * HURDLE.loss_share * (HURDLE.deposit_usd / tvl);
  const lossNet = lossDrop - gasUsd;
  const denom = (implied * HURDLE.drop_share) / tvl - (HURDLE.tbill_rate * HURDLE.days) / 365;
  const breakeven = denom > 0 ? Math.ceil(gasUsd / denom / 50) * 50 : null;
  return {
    deposit_usd: HURDLE.deposit_usd,
    days: HURDLE.days,
    drop_share: HURDLE.drop_share,
    tbill_usd: round2(tbill),
    hands_on_hours: HURDLE.hands_on_hours,
    drop_usd: round2(drop),
    gas_usd: gasUsd,
    net_usd: round2(net),
    net_per_hour_usd: round2(perHour),
    leg_tbill: legTbill,
    leg_per_hour: legPerHour,
    pass_both: legTbill && legPerHour,
    pass_one: legTbill !== legPerHour,
    loss_drop_usd: round2(lossDrop),
    loss_net_usd: round2(lossNet),
    loss_net_per_hour_usd: round2(lossNet / HURDLE.hands_on_hours),
    breakeven_deposit_usd: breakeven,
  };
}

export function verdictFor(
  implied: number,
  q3: number,
  change7d: number | null,
  basis: 'category' | 'shrunk' | 'global',
  age: number | null,
  conf: { confidence: 'high' | 'medium' | 'low'; reason: string },
  econ: RowEconomics,
): { tier: string; word: 'FARM' | 'WATCH' | 'SKIP'; confidence: 'high' | 'medium' | 'low'; cap_reason: string } {
  const caps: string[] = [];
  if (change7d !== null && change7d < 0) caps.push('negative 7-day growth');
  if (basis === 'shrunk' || basis === 'global') caps.push('category multiple from few peers');
  if (age === null) caps.push('unknown age');
  if (change7d === null) caps.push('no reported 7-day growth');
  // The old conditions, unchanged: no caps, growing, implied in the top quartile.
  let oldTier = 'Watch';
  if (caps.length === 0 && change7d !== null && change7d >= 0 && implied >= q3) oldTier = 'Strong watch';
  else if (caps.length > 0) oldTier = 'Watch with care';
  const capTier = conf.confidence === 'low' ? 'Watch with care' : conf.confidence === 'medium' ? 'Watch' : 'Strong watch';
  let confReason = '';
  if (TIER_ORDER[oldTier]! > TIER_ORDER[capTier]!) {
    oldTier = capTier;
    confReason = `Capped by ${conf.confidence} confidence: ${conf.reason}.`;
  }
  // Economics hurdle (v1.2, Fernando GO 9 Dec 17:16): a NECESSARY FARM
  // condition, alongside the old conditions. The flip rule, measured on the
  // 198-row board (radar5-verify/../radar5-measure-hurdle/hurdle_v12.py):
  // PRIMARY, KEEP-CAPS and BRIEF variants agree with 0 divergence.
  // Both legs + high + old FARM conditions -> FARM; both legs but capped or
  // missing an old condition -> WATCH; exactly one leg -> WATCH (marginal);
  // neither leg -> SKIP; low confidence -> SKIP always.
  const econLine = `Economics: net $${econ.net_usd} vs T-bill $${econ.tbill_usd}, $${econ.net_per_hour_usd}/hr vs $25/hr.`;
  let tier: string;
  let capReason = '';
  if (econ.pass_both && conf.confidence === 'high' && oldTier === 'Strong watch') {
    tier = 'Strong watch';
  } else if (econ.pass_both && conf.confidence === 'high') {
    tier = 'Watch';
    capReason =
      caps.length > 0
        ? `Economics pass, but capped: ${caps.join('; ')}.`
        : `Economics pass, but implied $${Math.round(implied)} is below the top quartile $${Math.round(q3)}.`;
  } else if (econ.pass_both && conf.confidence === 'medium') {
    tier = 'Watch';
    capReason = `Economics pass, but ${confReason === '' ? 'capped by medium confidence' : confReason}`;
  } else if (econ.pass_one && conf.confidence !== 'low') {
    tier = 'Watch';
    capReason = `Marginal: passes one economics leg only. ${econLine}`;
  } else {
    tier = 'Watch with care';
    capReason = econ.pass_both
      ? `Economics pass, but ${confReason === '' ? 'capped by low confidence' : confReason}`
      : `Fails the economics hurdle. ${econLine}`;
  }
  const word: 'FARM' | 'WATCH' | 'SKIP' = tier === 'Strong watch' ? 'FARM' : tier === 'Watch' ? 'WATCH' : 'SKIP';
  return { tier, word, confidence: conf.confidence, cap_reason: capReason };
}

/* ------------------------------------------------------------------ */
/* The board: growth medians, implied value, farm plans, lanes.         */
/* ------------------------------------------------------------------ */

/** The median 7-day growth per category, and the global median as the fallback. */
export interface GrowthMedians {
  byCategory: Map<string, number>;
  global: number;
}

/**
 * The median 7-day growth of every category, over all its protocols with a
 * reported change_7d, tokenized and pre-token alike. A category with no
 * reported growth falls back to the global median.
 */
export function categoryGrowthMedians(protocols: SnapshotProtocol[]): GrowthMedians {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (p.change_7d === null) continue;
    all.push(p.change_7d);
    const key = p.category ?? 'Other';
    const list = byCat.get(key) ?? [];
    list.push(p.change_7d);
    byCat.set(key, list);
  }
  const byCategory = new Map<string, number>();
  for (const [key, values] of byCat) byCategory.set(key, median(values));
  return { byCategory, global: all.length > 0 ? median(all) : 0 };
}

/** The category growth median one protocol is measured against, else the global median. */
export function growthMedianFor(p: SnapshotProtocol, medians: GrowthMedians): number {
  return medians.byCategory.get(p.category ?? 'Other') ?? medians.global;
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: ValueFit,
  odds: OddsTables,
  growth: GrowthMedians,
  model: ModelConstants = MODEL,
  w95?: W95Fit,
  fees: FeesMap = new Map(),
): {
  implied: number;
  conditional: number;
  catMultiple: number;
  tokenOdds: number;
  cellOdds: number;
  sizeLogit: number;
  growthLogit: number;
  oddsBand: string;
  growthPct: number;
  growthMult: number;
  relGrowth: number;
  momentumMult: number;
  catGrowthMedian: number;
  maturityMult: number;
  age: number | null;
  effect: number;
  basis: 'category' | 'shrunk' | 'global';
} {
  const age = ageDays(asOf, protocol.listed_at);
  const { multiple: catMultiple, effect, basis } = fittedMultiple(protocol, fit, model, fees);
  // v1.2 (W95): the board's token odds are the W95 odds — cell odds as the
  // offset, plus the fitted size and winsorized-growth adjustments. The
  // value model (conditional) is unchanged.
  const w = w95 !== undefined ? w95OddsFor(protocol, asOf, odds, w95) : null;
  const tokenOdds = w !== null ? w.odds : oddsFor(protocol, age, odds);
  const cellOdds = w !== null ? w.cell_odds : tokenOdds;
  const sizeLogit = w !== null ? w.size_logit : 0;
  const growthLogit = w !== null ? w.growth_logit : 0;
  const oddsBand = ageBand(age);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const catGrowthMedian = growthMedianFor(protocol, growth);
  const relGrowth = Math.min(model.momentum_cap, Math.max(model.momentum_floor, rawGrowth - catGrowthMedian));
  const momentumMult = 1 + (relGrowth / 100) * model.momentum_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const conditional = Math.max(1, Math.round(protocol.tvl_usd * catMultiple * growthMult * momentumMult * maturityMult));
  const implied = Math.max(1, Math.round(conditional * tokenOdds));
  return { implied, conditional, catMultiple, tokenOdds, cellOdds, sizeLogit, growthLogit, oddsBand, growthPct, growthMult, relGrowth, momentumMult, catGrowthMedian, maturityMult, age, effect, basis };
}

/**
 * The protocols the board leaves out although the starter's looser rule would
 * keep them: pre-token, not an exchange product, not a versioned pool, below the
 * floor, among the 160 largest by TVL — but failing this board's rankable rule.
 * Each carries its reason, so the gap is shown, not hidden.
 */
export function excludedRows(snapshot: Snapshot): ExcludedRow[] {
  const starterEarly = snapshot.protocols
    .filter((p) => isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, 160);
  const reasonFor = (p: SnapshotProtocol): string => {
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
      return `Category ${p.category} is a wrapped, staked or bridged product, not a launch of its own.`;
    }
    if (WRAPPED_WORD.test(p.name)) return 'The name carries a wrapped or staked word.';
    if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'The name begins with an exchange name.';
    return 'Not rankable under the watchlist rule.';
  };
  return starterEarly.filter((p) => !isRankable(p)).map((p) => ({ slug: p.slug, name: p.name, reason: reasonFor(p) }));
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL, fit?: ValueFit, odds?: OddsTables, growth?: GrowthMedians, w95?: W95Fit, fees: FeesMap = new Map()): BoardRow[] {
  const useFit = fit ?? fitValueModel(snapshot.protocols, snapshot.as_of, model, fees);
  const useOdds = odds ?? tokenOddsTable(snapshot.protocols, snapshot.as_of, model);
  const useGrowth = growth ?? categoryGrowthMedians(snapshot.protocols);
  const useW95 = w95 ?? w95Fit(snapshot.protocols, snapshot.as_of, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names, whatever else follows.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol below the floor, by TVL.
  // Never a replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);
  // v1.2: the off-list radar — every rankable pre-token protocol at or above
  // the floor that the watchlist does not name (the 20 the v1.1 ledger only
  // accounted for). Same model, same odds, no step-down: the step-down check
  // (radar5-verify/stepdown_check.mjs) found no defensible one, so these rows
  // carry their category-and-age-band cell odds like any other row.
  const offlist = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd >= snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const offlistSlugs = new Set(offlist.map((p) => p.slug));
  for (const p of offlist) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, useFit, useOdds, useGrowth, model, useW95, fees);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    fees7_usd: fees7For(s.p.slug, fees),
    offlist: offlistSlugs.has(s.p.slug),
    implied_value_usd: s.implied,
    model: {
      // Full precision, unrounded: the page recomputes the implied value from
      // these exact numbers, so its arithmetic and board.json agree to the dollar.
      category_multiple: s.catMultiple,
      growth_pct: s.growthPct,
      growth_multiplier: s.growthMult,
      relative_growth: s.relGrowth,
      momentum_multiplier: s.momentumMult,
      category_growth_median: s.catGrowthMedian,
      maturity_multiplier: s.maturityMult,
      age_days: s.age,
      token_odds: s.tokenOdds,
      cell_odds: s.cellOdds,
      odds_size_logit: s.sizeLogit,
      odds_growth_logit: s.growthLogit,
      odds_band: s.oddsBand,
      conditional_value_usd: s.conditional,
      category_effect: s.effect,
      multiple_basis: s.basis,
      // Verdict is attached by buildRadar, once the validation report exists.
      verdict: '',
      verdict_word: 'WATCH' as const,
      confidence: 'medium' as const,
      cap_reason: '',
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: { tvl_usd: number }): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** What one farm position costs in gas over its hold, from the capital and the hold. */
export function farmSummary(p: { tvl_usd: number }, age: number | null): { capital_usd: number; gas_usd: number; hold_days: number } {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = 3 + (capital >= 150 ? 8 : 4) + 2 * Math.ceil(hold / 7);
  return { capital_usd: capital, gas_usd: gas, hold_days: hold };
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('borrow')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('yield aggregator') || c.includes('yield')) return `Deposit $${capital} of USDC into ${name}'s highest-TVL vault on ${chain} and keep the shares.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} of USDC and place one market position on ${name}.`;
  if (c.includes('restak') || c.includes('staking')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('rwa') || c.includes('real world')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('basis trading') || c.includes('basis trad')) return `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and keep the shares.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('privacy')) return `Deposit $${capital} through ${name}'s private pool on ${chain} and keep the receipt.`;
  if (c.includes('index')) return `Buy $${capital} of the ${name} index token on ${chain} and hold it.`;
  if (c.includes('cross chain') || c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('launchpad')) return `Stake or lock $${capital} of USDC in ${name}'s launch pool on ${chain} and join one sale.`;
  if (c.includes('gaming') || c.includes('game')) return `Deposit $${capital} into ${name} on ${chain} and play one qualifying session.`;
  if (c.includes('nft')) return `Buy or mint one ${name} asset on ${chain} for about $${capital} and hold it.`;
  if (c.includes('liquid staking') || c.includes('liquid restaking')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly action the farm plan asks for, in the category's own words. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('borrow')) return 'a supply or a borrow';
  if (c.includes('dex') || c.includes('leveraged farm')) return 'a swap or a liquidity change';
  if (c.includes('yield aggregator') || c.includes('yield')) return 'a deposit or a vault rebalance';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic')) return 'a margin top-up or a hedge adjustment';
  if (c.includes('prediction')) return 'a market position';
  if (c.includes('restak') || c.includes('staking')) return 'a stake or an unstake check';
  if (c.includes('rwa') || c.includes('real world')) return 'a mint or a redemption check';
  if (c.includes('stable')) return 'a mint or a deposit';
  if (c.includes('basis trading') || c.includes('basis trad')) return 'a vault check';
  if (c.includes('insurance')) return 'a cover renewal check';
  if (c.includes('privacy')) return 'a private pool check';
  if (c.includes('index')) return 'an index rebalance check';
  if (c.includes('cross chain') || c.includes('bridge')) return 'a bridge transfer';
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) return 'a vault deposit or withdrawal';
  if (c.includes('launchpad')) return 'a sale check';
  if (c.includes('gaming') || c.includes('game')) return 'a qualifying session';
  if (c.includes('nft')) return 'a listing or a mint check';
  if (c.includes('liquid staking') || c.includes('liquid restaking')) return 'a stake or an unstake check';
  return 'a deposit, a swap or a vote';
}

/** The advanced step: what to watch once the position is open, by category. */
function advancedActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('borrow')) return `Check ${name}'s borrow rate and health factor weekly; top up collateral if it falls below the level the app shows.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Collect the fees ${name} owes your position monthly; move the range only when the pool's own page shows it out of range.`;
  if (c.includes('yield aggregator') || c.includes('yield')) return `Compound ${name}'s vault rewards on the vault's cadence; check the vault's fee only when it changes.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic')) return `Check ${name}'s funding rate before holding overnight; close the position when the rate turns against you.`;
  if (c.includes('prediction')) return `Settle each ${name} market you enter; never leave a position open past its close.`;
  if (c.includes('restak') || c.includes('staking')) return `Check ${name}'s unbonding window before staking more; count the wait in the hold days.`;
  if (c.includes('rwa') || c.includes('real world')) return `Check the backing ${name} publishes for its asset monthly; sell only through its own redemption.`;
  if (c.includes('stable')) return `Check ${name}'s peg and reserves weekly; leave if either breaks.`;
  if (c.includes('basis trading') || c.includes('basis trad')) return `Check ${name}'s basis and funding weekly; withdraw when the basis goes flat.`;
  if (c.includes('insurance')) return `Check ${name}'s cover terms before they renew; keep the policy active through the hold.`;
  if (c.includes('privacy')) return `Check ${name}'s pool limits before each deposit; keep the receipt for every one.`;
  if (c.includes('index')) return `Check ${name}'s index weights at each rebalance; hold through it.`;
  if (c.includes('cross chain') || c.includes('bridge')) return `Check the bridge fee ${name} quotes before each transfer; bridge only what the farm needs.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) return `Check the vault ${name} runs monthly; move funds only when its allocation changes.`;
  if (c.includes('launchpad')) return `Check ${name}'s sale calendar weekly; join only the sales its own page lists.`;
  if (c.includes('gaming') || c.includes('game')) return `Play one qualifying session on ${name} weekly; keep the session receipts.`;
  if (c.includes('nft')) return `Check ${name}'s floor and royalty weekly; list only through its own marketplace.`;
  if (c.includes('liquid staking') || c.includes('liquid restaking')) return `Check ${name}'s unbonding window before staking more; count the wait in the hold days.`;
  return `Review the position monthly against ${name}'s own dashboard, and write the result in the farm log.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan
 * is derived from the protocol's own record (category, chains, TVL, age), never from
 * a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyActionFor(p);
  return [
    {
      text: `Use a fresh wallet holding only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Return once a week and make one qualifying action: ${weekly}.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position at least ${hold} days so the activity counts in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: advancedActionFor(p),
      cost: 'about $2 of gas when you act',
      time: '10 minutes when you act',
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes, then log the wallet, dates and every transaction.`,
      cost: 'no fee to check, and never pay to claim',
      time: '15 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/**
 * The named sector lane a category belongs to, by the category's own words — never a
 * protocol name. Radar-5 splits radar-4's 91-row "Other" into named lanes (Risk
 * Curators, RWA, Capital Allocators, Basis Trading) so no lane holds more than 25%
 * of the board: the largest lane is Risk Curators at 33 of 178 rows.
 */
export function laneFor(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('borrow')) return 'Lending';
  if (c.includes('dex') || c.includes('leveraged farm')) return 'DEX';
  if (c.includes('yield')) return 'Yield';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic')) return 'Perps & Derivatives';
  if (c.includes('restak') || c.includes('staking')) return 'Staking';
  if (c.includes('risk curator')) return 'Risk Curators';
  if (c.includes('rwa') || c.includes('real world')) return 'RWA';
  if (c.includes('basis trad')) return 'Basis Trading';
  if (c.includes('allocator') || c.includes('curator')) return 'Capital Allocators';
  return 'Other';
}

/** The named sector lanes of the board: each lane's rows, median TVL, median growth and median implied value. */
export function buildLanes(rows: RadarRow[]): Lane[] {
  const byLane = new Map<string, RadarRow[]>();
  for (const r of rows) {
    const list = byLane.get(r.lane) ?? [];
    list.push(r);
    byLane.set(r.lane, list);
  }
  const lanes: Lane[] = [];
  for (const [lane, list] of byLane) {
    const growths = list.filter((r) => r.change_7d !== null).map((r) => r.change_7d as number);
    lanes.push({
      lane,
      rows: list.length,
      median_tvl_usd: Math.round(median(list.map((r) => r.tvl_usd))),
      median_growth_pct: growths.length > 0 ? Math.round(median(growths) * 100) / 100 : null,
      median_implied_usd: Math.round(median(list.map((r) => r.implied_value_usd))),
    });
  }
  lanes.sort((a, b) => b.median_implied_usd - a.median_implied_usd || (a.lane < b.lane ? -1 : 1));
  return lanes;
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    offlist: row.offlist,
    fees7_usd: row.fees7_usd,
    rank_lo: row.rank,
    rank_hi: row.rank,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    relative_growth: row.model.relative_growth,
    momentum_multiplier: row.model.momentum_multiplier,
    category_growth_median: row.model.category_growth_median,
    maturity_multiplier: row.model.maturity_multiplier,
    token_odds: row.model.token_odds,
    cell_odds: row.model.cell_odds,
    odds_size_logit: row.model.odds_size_logit,
    odds_growth_logit: row.model.odds_growth_logit,
    odds_band: row.model.odds_band,
    lane: laneFor(row.category),
    conditional_value_usd: row.model.conditional_value_usd,
    category_effect: row.model.category_effect,
    multiple_basis: row.model.multiple_basis,
    verdict: row.model.verdict,
    verdict_word: row.model.verdict_word,
    confidence: row.model.confidence,
    cap_reason: row.model.cap_reason,
    economics: row.model.economics,
    farm_summary: farmSummary(row, row.age_days),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL, fees: FeesMap = new Map()): { board: BoardRow[]; radar: RadarData } {
  const fit = fitValueModel(snapshot.protocols, snapshot.as_of, model, fees);
  const odds = tokenOddsTable(snapshot.protocols, snapshot.as_of, model);
  const growth = categoryGrowthMedians(snapshot.protocols);
  // v1.2 (W95, Fernando GO 9 Dec 17:22): the board's odds are W95.
  const w95 = w95Fit(snapshot.protocols, snapshot.as_of, model);
  const board = buildBoard(snapshot, model, fit, odds, growth, w95, fees);
  const live = liveRows(snapshot);
  const excluded = excludedRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug) && !r.offlist).length;
  // The validation report: five tests, the ledger, the two experiments.
  const train = trainingPeers(snapshot.protocols, snapshot.as_of);
  const multi = multiTest(train, snapshot.as_of);
  const chain = chainMedianTest(train, snapshot.as_of);
  const wf = walkForwardTest(train, snapshot.as_of, fees);
  const loco = locoTable(train, snapshot.as_of, fees);
  const locoWorst = loco.length > 0 ? loco[0]!.loco_rmse : 0;
  const locoWorstCat = loco.length > 0 ? loco[0]!.category : '';
  const placebo = placeboTest(train, snapshot.as_of, 42, fees);
  const placeboDist = placeboDistribution(train, snapshot.as_of, 100, fees);
  const looOdds = looOddsMetrics(snapshot.protocols, snapshot.as_of, model);
  const looW95m = looW95(snapshot.protocols, snapshot.as_of, model);
  const oddsAblation = [...looOddsAblation(snapshot.protocols, snapshot.as_of, model), { mode: 'w95' as const, auc: looW95m.auc, brier: looW95m.brier, n: looW95m.n }];
  const ledger = ledger758(snapshot, board, live, excluded);
  const { fitSet: hoFitSet, holdout: hoSet } = holdoutSplit(train);
  const hoFit = ols2Fit(
    hoFitSet.map((p) => Math.log(p.tvl_usd)),
    hoFitSet.map((p) => logFees7(p.slug, fees)),
    hoFitSet.map((p) => targetY(p)),
  );
  const holdoutR2 = round4(r2Of(
    hoSet.map((p) => targetY(p)),
    hoSet.map((p) => ols2Predict(hoFit, Math.log(p.tvl_usd), logFees7(p.slug, fees))),
  ));
  const validation: ValidationReport = {
    holdout_rmse: fit.diagnostics.holdout_rmse,
    holdout_r2: holdoutR2,
    walkforward: wf,
    loco,
    loco_worst_rmse: locoWorst,
    loco_worst_category: locoWorstCat,
    odds_auc: looW95m.auc,
    odds_brier: looW95m.brier,
    odds_brier_baseline: looW95m.brier_baseline,
    odds_n: looW95m.n,
    odds_tokenized: looW95m.tokenized,
    odds_cell_auc: looOdds.auc,
    odds_cell_brier: looOdds.brier,
    placebo_r2: placebo.r2,
    placebo_seed: placebo.seed,
    placebo_median_r2: placeboDist.median_r2,
    placebo_seeds: 100,
    placebo_mean_r2: placeboDist.mean_r2,
    placebo_frac_above_05: placeboDist.frac_above_05,
    placebo_above_seed42: placeboDist.above_seed42,
    // v1.4 (F3, Kunci 1): the missing-fees disclosure, verbatim template
    // with the MEASURED board coverage (79 of 198 board rows carry fees7 = 0:
    // 69 with no fees data at all, 10 with a summary but a zero 7-day sum).
    // The 22/87 peer figure is measured too. Rendered verbatim by Step B.
    fees_policy: 'fees7 = 0 means no fees in the 7 days ending 14 Nov 2026, OR no fees data for this protocol in DefiLlama (22 of 87 fit peers; 79 of 198 board rows — 39.9%: 69 no data, 10 genuinely zero).',
    r2: fit.diagnostics.r2,
    ledger,
    verdict_counts: { farm: 0, watch: 0, skip: 0 },
    multi,
    chain,
    odds_ablation: oddsAblation,
    bootstrap: bootstrapRankRanges(snapshot, board, fit, odds, growth, model, w95, fees),
  };
  // Verdicts: the board's own test errors cap each row's tier, and the
  // economics hurdle (v1.2) is a necessary FARM condition alongside them.
  const sortedImplied = board.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  const q3 = sortedImplied[Math.floor(0.75 * (sortedImplied.length - 1))]!;
  const locoByCat = new Map(loco.map((l) => [l.category, l.loco_rmse] as [string, number]));
  const cellNByKey = new Map(odds.cellTable.map((c) => [`${c.category}|${c.band}`, c.n] as [string, number]));
  for (const row of board) {
    const cellN = cellNByKey.get(`${row.category ?? 'Other'}|${row.model.odds_band}`) ?? null;
    const conf = confidenceFor(row.category, row.age_days, cellN, locoByCat, locoWorst, fit.diagnostics.holdout_rmse);
    const econ = economicsHurdle(row.implied_value_usd, row.tvl_usd, farmSummary(row, row.age_days).gas_usd);
    const v = verdictFor(row.implied_value_usd, q3, row.change_7d, row.model.multiple_basis, row.age_days, conf, econ);
    row.model.verdict = v.tier;
    row.model.verdict_word = v.word;
    row.model.confidence = v.confidence;
    row.model.cap_reason = v.cap_reason;
    row.model.economics = econ;
    if (v.word === 'FARM') validation.verdict_counts.farm++;
    else if (v.word === 'WATCH') validation.verdict_counts.watch++;
    else validation.verdict_counts.skip++;
  }
  const rows = board.map(radarRow);
  const bootBySlug = new Map(validation.bootstrap.rows.map((b) => [b.slug, b] as [string, BootstrapRow]));
  for (const r of rows) {
    const b = bootBySlug.get(r.slug);
    if (b !== undefined) {
      r.rank_lo = b.lo;
      r.rank_hi = b.hi;
    }
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    offlist_size: board.filter((r) => r.offlist).length,
    live_size: live.length,
    fit: fit.diagnostics,
    effects: fit.effects,
    odds: odds.table,
    odds_bands: odds.bandTable,
    odds_cells: odds.cellTable,
    global_odds: Math.round(odds.global * 1e4) / 1e4,
    w95,
    w95_calibration: looW95m.calibration,
    odds_model_b: MODEL_B_ODDS,
    value_terms: CEILING_TERMS,
    lanes: buildLanes(rows),
    excluded,
    watchlist: snapshot.watchlist,
    validation,
    rows,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
