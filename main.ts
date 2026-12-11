// Token Radar, radar-5.4 (F3): the entry program.
//
// Reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>),
// plus the as-of fees map lib/fees7.json (7-day DefiLlama fees ending
// 14 Nov 2026; missing = 0, FEES_MISSING, locked), scores every pre-token
// protocol with the model in lib/model.ts, writes the ranked board to
// /output/board.json, and copies this repository's dashboard/ and
// screenshots/ to /output. Last, it writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
//
// The board model is the F3 line (log TVL + log1p fees7): the Path 3 test
// found it beats the single-predictor line on the frozen holdout (1.8408 vs
// 1.9076), LOO (1.8829 vs 1.9236), paired splits (31/40 + 33/40) and
// walk-forward (2.2902 vs 2.3685). The multi-predictor fit runs here as a
// kill-tested experiment only — it is fitted, scored against the frozen
// thresholds, and killed when it fails, with the result recorded in the
// dashboard's model panel. The dashboard is a static page, no framework and
// no network: dashboard/index.html, dashboard/app.css and dashboard/app.js
// read /output/data.js, which this program writes from the same board.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODEL, boardIssue, buildRadar, dataScript, parseFees7, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const feesFile = join(here, 'lib', 'fees7.json');
if (!existsSync(feesFile)) {
  process.stderr.write(`token radar: no fees map at ${feesFile}: F3 needs lib/fees7.json (7-day DefiLlama fees as-of 14 Nov 2026)\n`);
  process.exit(2);
}
const fees = parseFees7(readFileSync(feesFile, 'utf8'));
const { board, radar } = buildRadar(snapshot, MODEL, fees);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const v = radar.validation;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: F3 fit (n=${radar.fit.n}): beta0 ${radar.fit.beta0} beta1(logTVL) ${radar.fit.beta1} beta2(log1p fees7) ${radar.fit.beta2} mean_log_fees7 ${radar.fit.mean_log_fees7}, R2 ${radar.fit.r2}, fees rows ${fees.size}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n` +
    `token radar: holdout RMSE ${v.holdout_rmse} (R2 ${v.holdout_r2}), walk-forward ${v.walkforward.line_rmse} vs baseline ${v.walkforward.line_baseline_rmse}, LOCO worst ${v.loco_worst_rmse} (${v.loco_worst_category}), odds AUC ${v.odds_auc} Brier ${v.odds_brier} vs ${v.odds_brier_baseline}, placebo R2 ${v.placebo_r2} (seed 42) median ${v.placebo_median_r2} over ${v.placebo_seeds} seeds\n` +
    `token radar: off-list rows ${radar.offlist_size} (no odds step-down); odds ablation ${v.odds_ablation.map((a) => `${a.mode} AUC ${a.auc} Brier ${a.brier}`).join(', ')}; bootstrap ${v.bootstrap.refits} refits seed ${v.bootstrap.seed} (${v.bootstrap.range})\n` +
    `token radar: W95 odds beta [${radar.w95.beta.map((b) => b.toFixed(3)).join(', ')}] clip +${radar.w95.clip_hi.toFixed(2)}% (growth mean ${radar.w95.mu_growth.toFixed(2)}, sd ${radar.w95.sd_growth.toFixed(2)}); LOO AUC ${v.odds_auc} Brier ${v.odds_brier} (cell-only ${v.odds_cell_auc} / ${v.odds_cell_brier})\n` +
    `token radar: verdicts under the economics hurdle FARM ${board.filter((r) => r.model.verdict_word === 'FARM').length} / WATCH ${board.filter((r) => r.model.verdict_word === 'WATCH').length} / SKIP ${board.filter((r) => r.model.verdict_word === 'SKIP').length}\n` +
    `token radar: multi-predictor ${v.multi.verdict} (holdout ${v.multi.holdout_rmse}, full R2 ${v.multi.full_r2}); chain-median ${v.chain.verdict} (standalone ${v.chain.standalone_holdout_rmse}, offset ${v.chain.offset_holdout_rmse})\n` +
    `token radar: 758-ledger ${v.ledger.ranked} + ${v.ledger.live} + ${v.ledger.excluded} + ${v.ledger.other} = ${v.ledger.total}\n`,
);
