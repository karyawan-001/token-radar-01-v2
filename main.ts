// main.ts — Northstar Radar: read the sealed snapshot, fit the peer model,
// write the ranked board, the dashboard data, and the dossier.
//
// Run:  MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
// The grader runs it twice; both runs write the same bytes.

import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { buildModel } from "./lib/peerfit.ts";
import type { Snapshot } from "./lib/peerfit.ts";

const ROOT = dirname(fileURLToPath(import.meta.url));

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1] != null) return process.argv[i + 1];
  return fallback;
}

function round(n: number, digits = 0): number {
  const f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

// Round to 3 significant figures: the dashboard's data file stays small
// enough for the dossier to show the dashboard's source whole.
function sig3(n: number): number {
  if (n === 0) return 0;
  const e = Math.floor(Math.log10(Math.abs(n)));
  const f = Math.pow(10, e - 2);
  return Math.round(n / f) * f;
}

function main(): void {
  const inputPath = resolve(arg("--input", "/input/snapshot.json"));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
  const snap = JSON.parse(readFileSync(inputPath, "utf8")) as Snapshot;
  const model = buildModel(snap);

  mkdirSync(join(outDir, "dashboard"), { recursive: true });
  mkdirSync(join(outDir, "screenshots"), { recursive: true });

  // board.json — the ranked board plus the full audit ledger, so every one
  // of the snapshot's protocols is accounted for somewhere in the output.
  const board = {
    title: "Northstar Radar — token launch radar",
    as_of: model.asOf,
    floor_usd: model.floorUsd,
    model: "peerfit-1: category median mcap/TVL multiples (winsorised at the live 90th percentile, shrunk to global), tilted by the fitted log-log size slope, crossed with fitted launch odds",
    validation: {
      heldout_miss_multiple: round(model.validation.heldoutMiss, 2),
      heldout_n: model.validation.heldoutN,
      walk_forward_miss_multiple: round(model.validation.walkMiss, 2),
      walk_forward_n: model.validation.walkN,
      odds_brier_heldout: round(model.validation.brier, 3),
      odds_brier_n: model.validation.brierN,
      placebo_coefficient: round(model.validation.placeboCoef, 3),
      baseline_median_multiple_miss: round(model.validation.baselineMiss, 2),
    },
    value_fit: {
      log_intercept: round(model.valueFit.a, 4),
      log_slope: round(model.valueFit.b, 4),
      r_squared: round(model.valueFit.r2, 3),
      n_live_peers: model.valueFit.n,
      residual_sd_log10: round(model.valueFit.residSd, 3),
      global_median_multiple: round(model.valueFit.globalMult, 3),
      category_multiples: Object.keys(model.valueFit.catMult).length,
    },
    lanes: model.lanes,
    rows: model.rows.map((r, i) => ({
      slug: r.slug,
      name: r.name,
      rank: i + 1,
      implied_value_usd: r.expected,
      farm_steps: r.plan.steps,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl,
      change_7d: r.change7d,
      age_years: r.ageYears == null ? null : round(r.ageYears, 2),
      peer_value_usd: Math.round(r.peerValue),
      launch_odds: round(r.odds, 3),
      net_per_hour_usd: round(r.plan.netPerHour, 2),
      farm_verdict: r.plan.verdict,
      rank_range: [r.rankLo, r.rankHi],
      watchlist: r.watchlist,
    })),
    live_token_ledger: model.liveLedger,
    set_aside: model.setAside,
  };
  writeFileSync(join(outDir, "board.json"), JSON.stringify(board, null, 2) + "\n");

  // dashboard/data.js — the compact arrays the page renders from. Kept
  // small on purpose: the dossier shows the dashboard's source whole only
  // while it fits in 65,536 bytes.
  const data = {
    meta: {
      asOf: model.asOf,
      floor: model.floorUsd,
      lanes: model.lanes,
      a: round(model.valueFit.a, 4),
      b: round(model.valueFit.b, 4),
      r2: round(model.valueFit.r2, 3),
      residSd: round(model.valueFit.residSd, 3),
      heldMiss: round(model.validation.heldoutMiss, 2),
      heldN: model.validation.heldoutN,
      walkMiss: round(model.validation.walkMiss, 2),
      walkN: model.validation.walkN,
      brier: round(model.validation.brier, 3),
      placebo: round(model.validation.placeboCoef, 3),
      baseMiss: round(model.validation.baselineMiss, 2),
      globalMult: round(model.valueFit.globalMult, 3),
      nLive: model.valueFit.n,
    },
    rows: model.rows.map((r) => [
      r.slug,
      r.name,
      r.category,
      r.chains.join("+"),
      r.tvl,
      r.change7d == null ? null : round(r.change7d, 1),
      Math.round(r.peerValue),
      round(r.odds, 2),
      r.expected,
      Math.round(r.plan.netPerHour),
      r.plan.verdict,
      r.rankLo,
      r.rankHi,
      r.watchlist ? 1 : 0,
      Math.round(r.plan.costUsd),
      round(r.plan.hours, 1),
    ]),
    // The scatter's cloud needs TVL and market cap but no names; the ledger
    // needs names but only for its top 30. Splitting them keeps data.js
    // small enough for the dossier to show the dashboard whole.
    liveTop: [...model.liveLedger]
      .filter((p) => p.mcap != null)
      .sort((a, b) => (b.mcap as number) - (a.mcap as number))
      .slice(0, 30)
      .map((p) => [p.slug, sig3(p.tvl), sig3(p.mcap as number)]),
    liveCloud: model.liveLedger
      .filter((p) => p.mcap != null)
      .map((p) => sig3(p.tvl) + "," + sig3(p.mcap as number))
      .join(";"),
    aside: model.setAside.map((p) => [p.slug, p.reason.startsWith("family") ? 1 : 0]),
  };
  writeFileSync(join(outDir, "dashboard", "data.js"), "window.NORTHSTAR=" + JSON.stringify(data) + ";\n");

  // The dashboard's own files, and the screenshots of it.
  for (const f of ["index.html", "app.css", "app.js"]) {
    cpSync(join(ROOT, "dashboard", f), join(outDir, "dashboard", f));
  }
  for (const f of readdirSync(join(ROOT, "screenshots"))) {
    if (/\.(png|jpe?g)$/i.test(f) && !f.startsWith("placeholder")) {
      cpSync(join(ROOT, "screenshots", f), join(outDir, "screenshots", f));
    }
  }

  writeFileSync(join(outDir, "dossier.json"), buildDossier(outDir, { text_max_bytes: 65536 }));

  console.log(
    JSON.stringify({
      rows: model.rows.length,
      watchlist_covered: model.rows.filter((r) => r.watchlist).length,
      lanes: model.lanes,
      top_expected_usd: model.rows[0]?.expected ?? 0,
      top_slug: model.rows[0]?.slug ?? "",
      heldout_miss: round(model.validation.heldoutMiss, 2),
      walk_miss: round(model.validation.walkMiss, 2),
      brier: round(model.validation.brier, 3),
      out_dir: outDir,
    }),
  );
}

main();
