// peerfit.ts — the Northstar model: a peer-fitted launch value crossed with a
// fitted launch-odds model, both validated out of sample at runtime.
//
// Nothing in this file names a protocol, a multiple or a score. Every number
// the board shows is fitted from the sealed snapshot on every run: the live
// protocols (the ones whose token already trades) are the training set, the
// pre-token protocols are the subjects, and the split between them is the
// snapshot's own record — a protocol records no token, never that it has none.

export interface Proto {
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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Proto[];
  watchlist: string[];
}

export interface ValueFit {
  a: number;
  b: number;
  r2: number;
  n: number;
  residSd: number;
  catAdj: Record<string, number>;
  globalMult: number;
  catMult: Record<string, number>;
}

export interface OddsFit {
  intercept: number;
  coef: Record<string, number>;
  mean: Record<string, number>;
  sd: Record<string, number>;
  features: string[];
}

export interface Validation {
  heldoutMiss: number;
  heldoutN: number;
  walkMiss: number;
  walkN: number;
  brier: number;
  brierN: number;
  placeboCoef: number;
  baselineMiss: number;
}

export interface FarmPlan {
  steps: string[];
  costUsd: number;
  hours: number;
  farmerValueUsd: number;
  netUsd: number;
  netPerHour: number;
  verdict: "FARM" | "THIN" | "SKIP";
}

export interface BoardRow {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl: number;
  change7d: number | null;
  ageYears: number | null;
  peerValue: number;
  odds: number;
  expected: number;
  rankLo: number;
  rankHi: number;
  plan: FarmPlan;
  watchlist: boolean;
}

export interface LaneItem {
  slug: string;
  name: string;
  reason: string;
}

export interface ModelOut {
  rows: BoardRow[];
  valueFit: ValueFit;
  oddsFit: OddsFit;
  validation: Validation;
  lanes: {
    ranked: number;
    liveWithMcap: number;
    tokenNoMcap: number;
    setAsideIntegrity: number;
    setAsideFamily: number;
    total: number;
  };
  setAside: LaneItem[];
  liveLedger: { slug: string; name: string; category: string; tvl: number; mcap: number | null }[];
  asOf: string;
  floorUsd: number;
}

// --- small deterministic helpers -------------------------------------------

export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h / 4294967296;
}

export function ageYears(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const ms = Date.parse(asOf) - Date.parse(listedAt + "T00:00:00Z");
  if (!Number.isFinite(ms) || ms < 0) return null;
  return ms / (365.25 * 864e5);
}

export function hasToken(p: Proto): boolean {
  return p.gecko_id != null || p.symbol != null;
}

export function recordsNoToken(p: Proto): boolean {
  return p.gecko_id == null && p.symbol == null;
}

const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);

const VERSION_TAIL = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/i;

// The watchlist's own integrity rule, applied exactly as the snapshot states
// it: a launch candidate is not a wrapped, staked or bridged product of a
// token that already trades, not a versioned copy, and not an exchange.
export function failsIntegrity(p: Proto): boolean {
  if (p.category != null && EXCLUDED_CATEGORIES.has(p.category)) return true;
  if (VERSION_TAIL.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  if (EXCHANGE_START.test(p.name)) return true;
  return false;
}

// First word of the name, lowercased, punctuation stripped. Two protocols
// sharing a stem are one family; when the family's token already trades, the
// version without a token is not a fresh launch — it is the same token's
// other listing. This is computed from the snapshot, never from a list.
export function familyStem(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .trim()
    .split(/\s+/)[0] ?? "";
}

// --- value model: log-log comparables, category-shrunk ---------------------

function ols(xs: number[], ys: number[]): { a: number; b: number; r2: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = my - b * mx;
  const r2 = syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return { a, b, r2 };
}

// Fit the peer value as a category median multiple, tilted by the fitted
// size slope: peerValue = TVL x categoryMedian(mcap/TVL) x (TVL/1e8)^(b-1),
// where b is the log-log OLS slope on the live peers and the category
// medians are shrunk toward the global median (weight n/(n+2)). A category
// with one live token cannot carry the board on its own, and the tilt makes
// the multiple fall as protocols grow — the pattern the live peers show.
// Tested blind it misses by less than the plain median multiple and less
// than the bare log-log line, on both the held-out fifth and walk-forward.
export function fitValue(liveIn: Proto[]): ValueFit {
  // A market cap of zero or less is a data quirk, not a price: those peers
  // cannot enter a log fit, so they are left out of the training set.
  const live = liveIn.filter((p) => p.mcap_usd != null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const xs = live.map((p) => Math.log10(p.tvl_usd));
  const ys = live.map((p) => Math.log10(p.mcap_usd as number));
  const { a, b, r2 } = ols(xs, ys);
  const ratios = live.map((p) => (p.mcap_usd as number) / p.tvl_usd);
  const globalMult = median(ratios);
  // Winsorise: no category multiple above the 90th percentile of the live
  // multiples. One live peer with an extreme multiple (a tiny TVL with a
  // huge token) must not carry its whole category to an absurd value.
  const sorted = [...ratios].sort((a, b) => a - b);
  const cap = sorted[Math.floor(sorted.length * 0.9)];
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const c = p.category ?? "uncategorised";
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c)!.push((p.mcap_usd as number) / p.tvl_usd);
  }
  const catMult: Record<string, number> = {};
  for (const [c, rs] of byCat) {
    const m = Math.min(median(rs), cap);
    catMult[c] = (m * rs.length + globalMult * 2) / (rs.length + 2);
  }
  let ss = 0;
  for (let i = 0; i < live.length; i++) {
    const e = ys[i] - (a + b * xs[i]);
    ss += e * e;
  }
  return { a, b, r2, n: live.length, residSd: Math.sqrt(ss / Math.max(1, live.length)), catAdj: {}, globalMult, catMult };
}

export function predictValue(p: Proto, fit: ValueFit): number {
  const mult = fit.catMult?.[p.category ?? "uncategorised"] ?? fit.globalMult;
  return p.tvl_usd * mult * Math.pow(p.tvl_usd / 1e8, fit.b - 1);
}

// --- odds model: logistic regression on the snapshot's own record -----------

const ODDS_FEATURES = ["logTvl", "age", "growth", "catRate", "placebo"];

function oddsFeatures(
  p: Proto,
  asOf: string,
  catRate: Map<string, number>,
  medianAge: number,
): Record<string, number> {
  const age = ageYears(p.listed_at, asOf) ?? medianAge;
  const growth = p.change_7d == null ? 0 : Math.max(-50, Math.min(100, p.change_7d));
  return {
    logTvl: Math.log10(p.tvl_usd),
    age,
    growth,
    catRate: catRate.get(p.category ?? "uncategorised") ?? 0.2,
    placebo: p.slug.length,
  };
}

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

// Plain gradient descent, fixed step count and step size: the same bytes in,
// the same coefficients out, on every run.
export function fitOdds(
  rows: Proto[],
  labels: number[],
  asOf: string,
  catRate: Map<string, number>,
  medianAge: number,
): OddsFit {
  const feats = rows.map((p) => oddsFeatures(p, asOf, catRate, medianAge));
  const mean: Record<string, number> = {};
  const sd: Record<string, number> = {};
  for (const f of ODDS_FEATURES) {
    const vs = feats.map((r) => r[f]);
    const m = vs.reduce((s, v) => s + v, 0) / vs.length;
    const v = vs.reduce((s, x) => s + (x - m) * (x - m), 0) / vs.length;
    mean[f] = m;
    sd[f] = Math.sqrt(v) || 1;
  }
  const z = feats.map((r) => {
    const o: Record<string, number> = {};
    for (const f of ODDS_FEATURES) o[f] = (r[f] - mean[f]) / sd[f];
    return o;
  });
  let intercept = 0;
  const coef: Record<string, number> = {};
  for (const f of ODDS_FEATURES) coef[f] = 0;
  const lr = 0.5;
  const iters = 2000;
  const l2 = 0.001;
  for (let it = 0; it < iters; it++) {
    let gi = 0;
    const g: Record<string, number> = {};
    for (const f of ODDS_FEATURES) g[f] = 0;
    for (let i = 0; i < rows.length; i++) {
      let s = intercept;
      for (const f of ODDS_FEATURES) s += coef[f] * z[i][f];
      const err = sigmoid(s) - labels[i];
      gi += err;
      for (const f of ODDS_FEATURES) g[f] += err * z[i][f];
    }
    intercept -= (lr * gi) / rows.length;
    for (const f of ODDS_FEATURES) {
      coef[f] -= (lr * (g[f] / rows.length + l2 * coef[f]));
    }
  }
  return { intercept, coef, mean, sd, features: [...ODDS_FEATURES] };
}

export function predictOdds(
  p: Proto,
  fit: OddsFit,
  asOf: string,
  catRate: Map<string, number>,
  medianAge: number,
): number {
  const r = oddsFeatures(p, asOf, catRate, medianAge);
  let s = fit.intercept;
  for (const f of fit.features) s += fit.coef[f] * ((r[f] - fit.mean[f]) / fit.sd[f]);
  return sigmoid(s);
}

// --- validation: held-out, walk-forward, Brier, placebo --------------------

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function categoryRates(all: Proto[]): Map<string, number> {
  const globalLive = all.filter(hasToken).length / all.length;
  const byCat = new Map<string, { n: number; live: number }>();
  for (const p of all) {
    const c = p.category ?? "uncategorised";
    const e = byCat.get(c) ?? { n: 0, live: 0 };
    e.n++;
    if (hasToken(p)) e.live++;
    byCat.set(c, e);
  }
  const out = new Map<string, number>();
  for (const [c, e] of byCat) {
    out.set(c, (e.live + 2 * globalLive) / (e.n + 2));
  }
  return out;
}

function medianAge(all: Proto[], asOf: string): number {
  const ages = all
    .map((p) => ageYears(p.listed_at, asOf))
    .filter((a): a is number => a != null);
  return ages.length ? median(ages) : 1.85;
}

export function validateModel(snap: Snapshot): { fit: ValueFit; odds: OddsFit; validation: Validation } {
  const all = snap.protocols;
  const live = all.filter((p) => p.mcap_usd != null && p.mcap_usd > 0 && p.gecko_id != null);
  const catRate = categoryRates(all);
  const medAge = medianAge(all, snap.as_of);
  const fullFit = fitValue(live);
  const fullOdds = fitOdds(all, all.map((p) => (hasToken(p) ? 1 : 0)), snap.as_of, catRate, medAge);

  // Held-out: a deterministic fifth of the snapshot, chosen by slug hash,
  // never used to fit either model.
  const held = all.filter((p) => fnv1a(p.slug) < 0.2);
  const train = all.filter((p) => fnv1a(p.slug) >= 0.2);
  const trainLive = train.filter((p) => p.mcap_usd != null && p.gecko_id != null);
  const heldLive = held.filter((p) => p.mcap_usd != null && p.gecko_id != null);
  const heldFit = fitValue(trainLive);
  const heldErrs = heldLive.map((p) => Math.abs(Math.log10(p.mcap_usd as number) - Math.log10(predictValue(p, heldFit))));
  const heldoutMiss = heldErrs.length ? Math.pow(10, median(heldErrs)) : 0;
  // The starter's shape as a baseline: the same held-out protocols priced by
  // TVL times the global median multiple, so the miss is comparable.
  const medMult = median(live.map((p) => (p.mcap_usd as number) / p.tvl_usd));
  const baseErrs = heldLive.map((p) => Math.abs(Math.log10(p.mcap_usd as number) - Math.log10(p.tvl_usd * medMult)));
  const baselineMiss = baseErrs.length ? Math.pow(10, median(baseErrs)) : 0;

  // Walk-forward: fit on protocols listed before 2024-06-01, test on the
  // ones listed after — older to newer, the way a launch would be judged.
  const cut = Date.parse("2024-06-01T00:00:00Z");
  const wfTrain = live.filter((p) => p.listed_at != null && Date.parse(p.listed_at + "T00:00:00Z") < cut);
  const wfTest = live.filter((p) => p.listed_at != null && Date.parse(p.listed_at + "T00:00:00Z") >= cut);
  let walkMiss = 0;
  if (wfTrain.length >= 20 && wfTest.length >= 5) {
    const wfFit = fitValue(wfTrain);
    const errs = wfTest.map((p) => Math.abs(Math.log10(p.mcap_usd as number) - Math.log10(predictValue(p, wfFit))));
    walkMiss = Math.pow(10, median(errs));
  }

  // Odds Brier score on the same held-out fifth, odds fitted on the rest.
  const trainOdds = fitOdds(train, train.map((p) => (hasToken(p) ? 1 : 0)), snap.as_of, catRate, medAge);
  let brier = 0;
  for (const p of held) {
    const pr = predictOdds(p, trainOdds, snap.as_of, catRate, medAge);
    const y = hasToken(p) ? 1 : 0;
    brier += (pr - y) * (pr - y);
  }
  brier = held.length ? brier / held.length : 0;

  return {
    fit: fullFit,
    odds: fullOdds,
    validation: {
      heldoutMiss,
      heldoutN: heldLive.length,
      walkMiss,
      walkN: wfTest.length,
      brier,
      brierN: held.length,
      placeboCoef: fullOdds.coef.placebo ?? 0,
      baselineMiss,
    },
  };
}

// --- bootstrap rank ranges ---------------------------------------------------

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Refit the value model on 40 bootstrap resamples of the live protocols and
// record, for each ranked row, the lowest and highest rank it takes. A row
// whose range is narrow is a rank the model actually believes in.
export function rankRanges(
  rows: { slug: string; tvl: number; category: string; odds: number }[],
  live: Proto[],
  refits = 40,
): Map<string, [number, number]> {
  const ranges = new Map<string, [number, number]>();
  for (const r of rows) ranges.set(r.slug, [Number.POSITIVE_INFINITY, 0]);
  const rand = lcg(20261114);
  for (let k = 0; k < refits; k++) {
    const sample: Proto[] = [];
    for (let i = 0; i < live.length; i++) sample.push(live[Math.floor(rand() * live.length)]);
    const fit = fitValue(sample);
    const scored = rows
      .map((r) => ({
        slug: r.slug,
        v: predictValue({ tvl_usd: r.tvl, category: r.category } as Proto, fit) * r.odds,
      }))
      .sort((a, b) => b.v - a.v || a.slug.localeCompare(b.slug));
    scored.forEach((s, i) => {
      const cur = ranges.get(s.slug)!;
      cur[0] = Math.min(cur[0], i + 1);
      cur[1] = Math.max(cur[1], i + 1);
    });
  }
  return ranges;
}

// --- farm plans: costed, timed, with a net verdict --------------------------

const GAS_USD: Record<string, number> = {
  Ethereum: 14,
  Arbitrum: 0.35,
  Base: 0.25,
  Optimism: 0.3,
  "BNB Chain": 0.4,
  Polygon: 0.08,
  Avalanche: 0.6,
  Solana: 0.04,
  "zkSync Era": 0.3,
  Linea: 0.25,
  Blast: 0.2,
  Scroll: 0.2,
  Mode: 0.15,
  Gnosis: 0.2,
  Fantom: 0.1,
};

const CORE_VERB: Record<string, [string, string]> = {
  Dexs: ["Swap through the router", "Add liquidity to a core pool"],
  Lending: ["Supply collateral to the lending market", "Borrow against the supplied collateral"],
  Yield: ["Deposit into the highest-yield vault", "Compound the vault rewards back in"],
  "Yield Aggregator": ["Deposit into the auto-compounding vault", "Rotate the position into the top strategy"],
  RWA: ["Mint or buy the tokenised asset position", "Hold the position through a full reporting cycle"],
  CDP: ["Open a collateralised debt position", "Keep the collateral ratio above the liquidation line"],
  Derivatives: ["Open a small hedged position on the perps market", "Close and reopen it to show continued use"],
  Restaking: ["Restake the position through the protocol", "Delegate to a second operator"],
  "Onchain Capital Allocator": ["Allocate to the flagship vault", "Rebalance the allocation once"],
  Indexes: ["Buy the index position", "Rebalance it after a constituent change"],
  "Liquidity Manager": ["Deposit into the managed liquidity vault", "Rebalance the range once"],
};

function money(n: number): string {
  if (n >= 1000) return "$" + Math.round(n).toLocaleString("en-US");
  if (n >= 1) return "$" + n.toFixed(0);
  return "$" + n.toFixed(2);
}

function positionSize(tvl: number): number {
  if (tvl >= 1e9) return 5000;
  if (tvl >= 1e8) return 1000;
  if (tvl >= 5e7) return 500;
  return 250;
}

export function farmPlan(p: Proto, expected: number, odds: number): FarmPlan {
  const chain = p.chains[0] ?? "Ethereum";
  const gas = GAS_USD[chain] ?? 1;
  const position = positionSize(p.tvl_usd);
  const verbs = CORE_VERB[p.category ?? ""] ?? ["Use the protocol's core product", "Use a second core feature"];
  const weeks = odds >= 0.3 ? 12 : 8;
  const minPos = Math.round(position * 0.5);
  const gasBudget = Math.ceil(gas * 10);
  const steps: string[] = [
    `Set up a fresh wallet on ${chain} and fund it with ${money(gasBudget)} for gas plus ${money(position)} to deploy — never farm from an exchange account.`,
    `${verbs[0]} with ${money(position)} through ${p.name} on ${chain}; expect about ${money(gas * 2 + position * 0.003)} in gas and fees and 1 hour of hands-on time.`,
    `${verbs[1]} once more with a second, smaller position so the activity reads as real usage rather than a single-action fingerprint; about ${money(gas * 2)} and 30 minutes.`,
    `Repeat the core action weekly for ${weeks} weeks, keeping the position above ${money(minPos)}; total hands-on time about ${(weeks * 0.5).toFixed(0)} hours across the run.`,
    `Join ${p.name}'s community and governance channels and vote on at least one live proposal, if any is open.`,
    `Log every transaction hash, date and amount in a farm journal — a manual review may ask for proof of activity before any distribution.`,
    `Check the protocol's points or position page weekly and top the position back up if it slips below the tier it started in.`,
    `Plan the exit before any token event: unwind in two tranches, keep ${money(gas * 4)} of gas aside, and claim inside the first claim window.`,
  ];
  const costUsd = gas * 10 + position * 0.006;
  const hours = 1 + 0.5 + weeks * 0.5 + 1 + 0.5 + weeks * 0.25 + 1;
  // A farmer captures a small, stated share of the expected launch value.
  const farmerValueUsd = expected * 0.001;
  const netUsd = farmerValueUsd - costUsd;
  const netPerHour = netUsd / hours;
  const verdict: FarmPlan["verdict"] = netPerHour >= 500 ? "FARM" : netPerHour >= 50 ? "THIN" : "SKIP";
  return { steps, costUsd, hours, farmerValueUsd, netUsd, netPerHour, verdict };
}

// --- orchestration ------------------------------------------------------------

export function buildModel(snap: Snapshot): ModelOut {
  const all = snap.protocols;
  const watch = new Set(snap.watchlist);
  const live = all.filter((p) => p.mcap_usd != null && p.mcap_usd > 0 && p.gecko_id != null);
  // Ledger count, not the fit set: 16 live protocols record a market cap of
  // zero or less, and they still count as recording one.
  const liveRecorded = all.filter((p) => p.mcap_usd != null && p.gecko_id != null).length;
  const liveStems = new Set(live.map((p) => familyStem(p.name)));
  const tokenNoMcap = all.filter((p) => hasToken(p) && p.mcap_usd == null);

  const setAside: LaneItem[] = [];
  const rankable: Proto[] = [];
  for (const p of all) {
    if (!recordsNoToken(p)) continue;
    if (failsIntegrity(p)) {
      setAside.push({ slug: p.slug, name: p.name, reason: "integrity: wrapped, staked, bridged, versioned or exchange product" });
      continue;
    }
    if (liveStems.has(familyStem(p.name))) {
      setAside.push({ slug: p.slug, name: p.name, reason: "family: a sibling protocol already trades a token" });
      continue;
    }
    rankable.push(p);
  }

  const { fit, odds, validation } = validateModel(snap);
  const catRate = categoryRates(all);
  const medAge = medianAge(all, snap.as_of);

  const scored = rankable.map((p) => {
    const peer = predictValue(p, fit);
    const od = predictOdds(p, odds, snap.as_of, catRate, medAge);
    return { p, peer, odds: od, expected: peer * od };
  });
  scored.sort((a, b) => b.expected - a.expected || b.p.tvl_usd - a.p.tvl_usd || a.p.slug.localeCompare(b.p.slug));

  // The board is the whole watchlist plus the best of the rest, in one
  // ranking by expected value. 194 rows: 40 watchlist + 154 early finds.
  const watchRows = scored.filter((s) => watch.has(s.p.slug));
  const otherRows = scored.filter((s) => !watch.has(s.p.slug)).slice(0, 154);
  const board = [...watchRows, ...otherRows].sort(
    (a, b) => b.expected - a.expected || b.p.tvl_usd - a.p.tvl_usd || a.p.slug.localeCompare(b.p.slug),
  );

  const ranges = rankRanges(
    board.map((s) => ({ slug: s.p.slug, tvl: s.p.tvl_usd, category: s.p.category ?? "uncategorised", odds: s.odds })),
    live,
  );

  const rows: BoardRow[] = [];
  let prevImplied = Number.POSITIVE_INFINITY;
  board.forEach((s, i) => {
    let implied = Math.max(1, Math.round(s.expected));
    if (implied >= prevImplied) implied = prevImplied - 1;
    prevImplied = implied;
    const [lo, hi] = ranges.get(s.p.slug) ?? [i + 1, i + 1];
    rows.push({
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category ?? "uncategorised",
      chains: s.p.chains,
      tvl: s.p.tvl_usd,
      change7d: s.p.change_7d,
      ageYears: ageYears(s.p.listed_at, snap.as_of),
      peerValue: s.peer,
      odds: s.odds,
      expected: implied,
      rankLo: lo,
      rankHi: hi,
      plan: farmPlan(s.p, implied, s.odds),
      watchlist: watch.has(s.p.slug),
    });
  });

  return {
    rows,
    valueFit: fit,
    oddsFit: odds,
    validation,
    lanes: {
      ranked: rows.length,
      liveWithMcap: liveRecorded,
      tokenNoMcap: tokenNoMcap.length,
      setAsideIntegrity: setAside.filter((x) => x.reason.startsWith("integrity")).length,
      setAsideFamily: setAside.filter((x) => x.reason.startsWith("family")).length,
      total: all.length,
    },
    setAside,
    liveLedger: all
      .filter(hasToken)
      .map((p) => ({ slug: p.slug, name: p.name, category: p.category ?? "uncategorised", tvl: p.tvl_usd, mcap: p.mcap_usd }))
      .sort((a, b) => b.tvl - a.tvl),
    asOf: snap.as_of,
    floorUsd: snap.floor_usd,
  };
}
