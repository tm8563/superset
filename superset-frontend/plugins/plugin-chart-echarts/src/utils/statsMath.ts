/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import { DataRecord } from '@superset-ui/core';
import { readFiniteNumber } from './categoricalChart';

export interface SampleStats {
  count: number;
  min: number;
  q1: number;
  median: number;
  mean: number;
  q3: number;
  max: number;
  sd: number;
  se: number;
}

export function quantileSorted(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * Math.max(0, Math.min(1, p));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeSampleStats(values: number[]): SampleStats | null {
  const clean = values
    .filter(v => Number.isFinite(v))
    .slice()
    .sort((a, b) => a - b);
  const n = clean.length;
  if (n === 0) return null;
  const sum = clean.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const variance =
    n > 1 ? clean.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(Math.max(0, variance));
  const se = n > 0 ? sd / Math.sqrt(n) : 0;
  return {
    count: n,
    min: clean[0],
    q1: quantileSorted(clean, 0.25),
    median: quantileSorted(clean, 0.5),
    mean,
    q3: quantileSorted(clean, 0.75),
    max: clean[n - 1],
    sd,
    se,
  };
}

export interface ViolinDensityPoint {
  value: number;
  density: number;
}

/**
 * Computes Gaussian kernel density curve and quartiles for a category's numeric samples.
 */
export function computeViolinDistribution(
  values: number[],
  steps = 36,
  bandwidthFactor = 1.0,
): { stats: SampleStats; curve: ViolinDensityPoint[] } | null {
  const stats = computeSampleStats(values);
  if (!stats) return null;
  const clean = values.filter(v => Number.isFinite(v));
  const span = Math.max(0, stats.max - stats.min);
  const iqr = Math.max(0, stats.q3 - stats.q1);
  const scaleEst =
    stats.sd > 0 && iqr > 0
      ? Math.min(stats.sd, iqr / 1.34)
      : Math.max(stats.sd, iqr / 1.34);

  let bw =
    clean.length > 1 && scaleEst > 1e-9
      ? 0.9 * scaleEst * clean.length ** -0.2
      : Math.max(span * 0.2, Math.abs(stats.mean) * 0.08, 1);
  bw = Math.max(1e-9, bw * Math.max(0.25, Math.min(3, bandwidthFactor)));

  const lo = stats.min - bw * 1.4;
  const hi = stats.max + bw * 1.4;
  const nSteps = Math.max(12, Math.min(80, steps));
  const curve: ViolinDensityPoint[] = [];
  const invNorm = 1 / (Math.sqrt(2 * Math.PI) * bw * clean.length);

  for (let i = 0; i < nSteps; i += 1) {
    const x = lo + ((hi - lo) * i) / (nSteps - 1);
    let acc = 0;
    for (let j = 0; j < clean.length; j += 1) {
      const z = (x - clean[j]) / bw;
      acc += Math.exp(-0.5 * z * z);
    }
    curve.push({ value: x, density: acc * invNorm });
  }

  return { stats, curve };
}

export type ErrorBarStatMode =
  | 'ci95'
  | 'sd1'
  | 'sd2'
  | 'se'
  | 'minmax'
  | 'explicit';

/** Approximate two-sided 95% Student-t critical multiplier cleanly across sample sizes. */
function tCritical95(df: number): number {
  if (df <= 1) return 12.706;
  if (df === 2) return 4.303;
  if (df === 3) return 3.182;
  if (df === 4) return 2.776;
  if (df === 5) return 2.571;
  if (df <= 8) return 2.365;
  if (df <= 12) return 2.179;
  if (df <= 20) return 2.086;
  if (df <= 30) return 2.042;
  return 1.96;
}

export function computeErrorInterval(
  values: number[],
  mode: Exclude<ErrorBarStatMode, 'explicit'>,
): {
  center: number;
  lower: number;
  upper: number;
  margin: number;
  stats: SampleStats;
} | null {
  const stats = computeSampleStats(values);
  if (!stats) return null;
  if (mode === 'minmax') {
    return {
      center: stats.mean,
      lower: stats.min,
      upper: stats.max,
      margin: Math.max(stats.max - stats.mean, stats.mean - stats.min),
      stats,
    };
  }
  let margin = 0;
  if (mode === 'se') {
    margin = stats.se;
  } else if (mode === 'sd1') {
    margin = stats.sd;
  } else if (mode === 'sd2') {
    margin = stats.sd * 2;
  } else {
    margin = stats.count > 1 ? tCritical95(stats.count - 1) * stats.se : 0;
  }
  return {
    center: stats.mean,
    lower: stats.mean - margin,
    upper: stats.mean + margin,
    margin,
    stats,
  };
}

export type StreamBaselineMode = 'silhouette' | 'wiggle';

/**
 * Computes stacked lower/upper y coordinates per series & X index for centered Streamgraphs.
 */
export function computeStreamBaseline(
  seriesValues: number[][],
  mode: StreamBaselineMode = 'wiggle',
): { lower: number[][]; upper: number[][] } {
  const sCount = seriesValues.length;
  const xCount = sCount ? seriesValues[0].length : 0;
  const lower = seriesValues.map(() =>
    Array.from<number>({ length: xCount }).fill(0),
  );
  const upper = seriesValues.map(() =>
    Array.from<number>({ length: xCount }).fill(0),
  );
  if (!sCount || !xCount) return { lower, upper };

  const baseline = Array.from<number>({ length: xCount }).fill(0);
  if (mode === 'silhouette') {
    for (let x = 0; x < xCount; x += 1) {
      let total = 0;
      for (let s = 0; s < sCount; s += 1) {
        total += Math.max(0, seriesValues[s][x] ?? 0);
      }
      baseline[x] = -0.5 * total;
    }
  } else {
    // Byron & Wattenberg slope-minimizing wiggle offset
    baseline[0] = 0;
    for (let x = 1; x < xCount; x += 1) {
      let denom = 0;
      let weightedSlope = 0;
      for (let s = 0; s < sCount; s += 1) {
        const yVal = Math.max(0, seriesValues[s][x] ?? 0);
        denom += yVal;
        let partial =
          0.5 * ((seriesValues[s][x] ?? 0) - (seriesValues[s][x - 1] ?? 0));
        for (let below = 0; below < s; below += 1) {
          partial +=
            (seriesValues[below][x] ?? 0) - (seriesValues[below][x - 1] ?? 0);
        }
        weightedSlope += yVal * partial;
      }
      const step = denom > 1e-9 ? -weightedSlope / denom : 0;
      baseline[x] = baseline[x - 1] + step;
    }
    // Re-center mean vertically around 0 so chart stays visually balanced
    let midSum = 0;
    for (let x = 0; x < xCount; x += 1) {
      let colSum = 0;
      for (let s = 0; s < sCount; s += 1) {
        colSum += Math.max(0, seriesValues[s][x] ?? 0);
      }
      midSum += baseline[x] + 0.5 * colSum;
    }
    const shift = midSum / xCount;
    for (let x = 0; x < xCount; x += 1) {
      baseline[x] -= shift;
    }
  }

  for (let x = 0; x < xCount; x += 1) {
    let cursor = baseline[x];
    for (let s = 0; s < sCount; s += 1) {
      const val = Math.max(0, seriesValues[s][x] ?? 0);
      lower[s][x] = cursor;
      upper[s][x] = cursor + val;
      cursor += val;
    }
  }

  return { lower, upper };
}

export interface MarimekkoColumnInput {
  key: string;
  label: string;
  filters: Record<string, string>;
  widthValue: number;
  stacks: Record<string, number>;
}

export interface MarimekkoTile {
  colKey: string;
  colLabel: string;
  stackName: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  rawCellValue: number;
  colTotalY: number;
  colWidthPct: number;
  cellColPct: number;
  filters: Record<string, string>;
}

export function computeMarimekkoLayout(
  columns: MarimekkoColumnInput[],
  stackOrder: string[],
  normalizeY = true,
): {
  tiles: MarimekkoTile[];
  colBands: Array<{
    key: string;
    label: string;
    x0: number;
    x1: number;
    widthPct: number;
    totalWidthVal: number;
    totalYVal: number;
  }>;
  maxY: number;
} {
  const validCols = columns.filter(c => c.widthValue > 0);
  const grandWidth = validCols.reduce((a, b) => a + b.widthValue, 0);
  if (grandWidth <= 0) {
    return { tiles: [], colBands: [], maxY: 100 };
  }

  const tiles: MarimekkoTile[] = [];
  const colBands: Array<{
    key: string;
    label: string;
    x0: number;
    x1: number;
    widthPct: number;
    totalWidthVal: number;
    totalYVal: number;
  }> = [];

  let xCursor = 0;
  let maxY = normalizeY ? 100 : 0;

  validCols.forEach(col => {
    const colWidthPct = (col.widthValue / grandWidth) * 100;
    const x0 = xCursor;
    const x1 = x0 + colWidthPct;
    xCursor = x1;

    const totalY = stackOrder.reduce(
      (sum, name) => sum + Math.max(0, col.stacks[name] ?? 0),
      0,
    );
    if (!normalizeY) {
      maxY = Math.max(maxY, totalY);
    }

    colBands.push({
      key: col.key,
      label: col.label,
      x0,
      x1,
      widthPct: colWidthPct,
      totalWidthVal: col.widthValue,
      totalYVal: totalY,
    });

    let yCursor = 0;
    stackOrder.forEach(stackName => {
      const rawCell = Math.max(0, col.stacks[stackName] ?? 0);
      if (rawCell <= 0 || totalY <= 0) return;
      const cellColPct = (rawCell / totalY) * 100;
      const heightSpan = normalizeY ? cellColPct : rawCell;
      tiles.push({
        colKey: col.key,
        colLabel: col.label,
        stackName,
        x0,
        x1,
        y0: yCursor,
        y1: yCursor + heightSpan,
        rawCellValue: rawCell,
        colTotalY: totalY,
        colWidthPct,
        cellColPct,
        filters: col.filters,
      });
      yCursor += heightSpan;
    });
  });

  return { tiles, colBands, maxY: Math.max(1, maxY) };
}

export interface WaffleAllocationItem {
  key: string;
  label: string;
  value: number;
  pct: number;
  cells: number;
}

/** Hamilton largest-remainder rounding so allocated square count sums cleanly to `totalCells`. */
export function computeWaffleAllocation(
  items: Array<{ key: string; label: string; value: number }>,
  totalCells = 100,
): WaffleAllocationItem[] {
  const positives = items.filter(
    it => Number.isFinite(it.value) && it.value > 0,
  );
  const sum = positives.reduce((acc, it) => acc + it.value, 0);
  if (sum <= 0 || totalCells <= 0) return [];

  const quotas = positives.map(it => {
    const exact = (it.value / sum) * totalCells;
    return {
      key: it.key,
      label: it.label,
      value: it.value,
      pct: (it.value / sum) * 100,
      base: Math.floor(exact),
      rem: exact - Math.floor(exact),
    };
  });

  let remaining = totalCells - quotas.reduce((acc, item) => acc + item.base, 0);
  const byRemainder = quotas
    .map((q, idx) => ({ idx, rem: q.rem }))
    .sort((a, b) => b.rem - a.rem);

  for (let i = 0; i < remaining; i += 1) {
    quotas[byRemainder[i % byRemainder.length].idx].base += 1;
  }

  return quotas.map(q => ({
    key: q.key,
    label: q.label,
    value: q.value,
    pct: q.pct,
    cells: q.base,
  }));
}

export interface VennRegion {
  id: string;
  sets: string[];
  label: string;
  value: number;
  exclusiveValue: number;
}

export interface VennSolvedData {
  sets: Array<{ name: string; total: number }>;
  regions: VennRegion[];
  jaccardPct: number | null;
}

export function solveVennData(
  rows: DataRecord[],
  setCol: string,
  metricCol: string,
  entityCol?: string,
): VennSolvedData {
  if (!rows.length || !setCol) {
    return { sets: [], regions: [], jaccardPct: null };
  }

  if (entityCol) {
    // Co-occurrence mode: group unique entities -> set memberships
    const entitySets = new Map<string, Set<string>>();
    const entityWeight = new Map<string, number>();
    const setFreq = new Map<string, number>();

    rows.forEach(row => {
      const entityVal = String(row[entityCol] ?? '').trim();
      const setVal = String(row[setCol] ?? '').trim();
      if (!entityVal || !setVal) return;
      if (!entitySets.has(entityVal)) entitySets.set(entityVal, new Set());
      entitySets.get(entityVal)!.add(setVal);
      const w = metricCol ? (readFiniteNumber(row[metricCol]) ?? 1) : 1;
      entityWeight.set(
        entityVal,
        Math.max(entityWeight.get(entityVal) ?? 0, w),
      );
      setFreq.set(setVal, (setFreq.get(setVal) ?? 0) + 1);
    });

    const topSets = [...setFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);

    const setTotals = new Map<string, number>(topSets.map(s => [s, 0]));
    const excBuckets = new Map<string, { sets: string[]; value: number }>();

    entitySets.forEach((memberOf, entityKey) => {
      const matched = topSets.filter(s => memberOf.has(s));
      if (!matched.length) return;
      const val = entityWeight.get(entityKey) ?? 1;
      matched.forEach(s => setTotals.set(s, (setTotals.get(s) ?? 0) + val));
      const key = matched.join(' ∩ ');
      if (!excBuckets.has(key))
        excBuckets.set(key, { sets: matched, value: 0 });
      excBuckets.get(key)!.value += val;
    });

    const regions: VennRegion[] = [];
    // Always populate pair intersections even if 0 for 2-set clarity
    if (topSets.length >= 2) {
      const interVal = [...excBuckets.values()]
        .filter(b => b.sets.includes(topSets[0]) && b.sets.includes(topSets[1]))
        .reduce((a, b) => a + b.value, 0);
      const unionVal =
        (setTotals.get(topSets[0]) ?? 0) +
        (setTotals.get(topSets[1]) ?? 0) -
        interVal;
      const jaccardPct = unionVal > 0 ? (interVal / unionVal) * 100 : 0;

      excBuckets.forEach((bucket, label) => {
        regions.push({
          id: label,
          sets: bucket.sets,
          label,
          value: bucket.value,
          exclusiveValue: bucket.value,
        });
      });

      return {
        sets: topSets.map(name => ({ name, total: setTotals.get(name) ?? 0 })),
        regions,
        jaccardPct,
      };
    }

    excBuckets.forEach((bucket, label) => {
      regions.push({
        id: label,
        sets: bucket.sets,
        label,
        value: bucket.value,
        exclusiveValue: bucket.value,
      });
    });

    return {
      sets: topSets.map(name => ({ name, total: setTotals.get(name) ?? 0 })),
      regions,
      jaccardPct: null,
    };
  }

  // Pre-aggregated mode: setCol carries labels like "A", "B", "A & B", "A + B"
  const regionMap = new Map<string, VennRegion>();
  const setTotals = new Map<string, number>();

  rows.forEach(row => {
    const rawLabel = String(row[setCol] ?? '').trim();
    const val = Math.max(
      0,
      (metricCol ? readFiniteNumber(row[metricCol]) : null) ?? 1,
    );
    if (!rawLabel || val <= 0) return;
    const parts = rawLabel
      .split(/\s*(?:&|\+|∩|,|\band\b)\s*/i)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (!parts.length) return;
    const normSets = [...new Set(parts)].sort();
    const key = normSets.join(' ∩ ');
    if (!regionMap.has(key)) {
      regionMap.set(key, {
        id: key,
        sets: normSets,
        label: key,
        value: 0,
        exclusiveValue: 0,
      });
    }
    regionMap.get(key)!.exclusiveValue += val;
    regionMap.get(key)!.value += val;
    normSets.forEach(s => setTotals.set(s, (setTotals.get(s) ?? 0) + val));
  });

  const topSets = [...setTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, total]) => ({ name, total }));

  let jaccardPct: number | null = null;
  if (topSets.length >= 2) {
    const [a, b] = [topSets[0].name, topSets[1].name];
    const inter = [...regionMap.values()]
      .filter(r => r.sets.includes(a) && r.sets.includes(b))
      .reduce((acc, r) => acc + r.exclusiveValue, 0);
    const unionVal = topSets[0].total + topSets[1].total - inter;
    jaccardPct = unionVal > 0 ? (inter / unionVal) * 100 : 0;
  }

  return {
    sets: topSets,
    regions: [...regionMap.values()],
    jaccardPct,
  };
}

/** Computes exact circle intersection area for radii r1, r2 separated by center distance d. */
export function circleOverlapArea(r1: number, r2: number, d: number): number {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) {
    const rMin = Math.min(r1, r2);
    return Math.PI * rMin * rMin;
  }
  const r1Sq = r1 * r1;
  const r2Sq = r2 * r2;
  const alpha = Math.acos(
    Math.max(-1, Math.min(1, (d * d + r1Sq - r2Sq) / (2 * d * r1))),
  );
  const beta = Math.acos(
    Math.max(-1, Math.min(1, (d * d + r2Sq - r1Sq) / (2 * d * r2))),
  );
  const lens =
    r1Sq * alpha +
    r2Sq * beta -
    0.5 *
      Math.sqrt(
        Math.max(
          0,
          (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2),
        ),
      );
  return Math.max(0, lens);
}

/** Bisection solver finding center distance d so two circles achieve target geometric overlap area. */
export function solveCircleDistanceForOverlap(
  r1: number,
  r2: number,
  targetArea: number,
): number {
  const maxOverlap = Math.PI * Math.min(r1, r2) ** 2;
  if (targetArea <= 0) return r1 + r2 + 12;
  if (targetArea >= maxOverlap) return Math.abs(r1 - r2);
  let lo = Math.abs(r1 - r2);
  let hi = r1 + r2;
  for (let i = 0; i < 36; i += 1) {
    const mid = 0.5 * (lo + hi);
    if (circleOverlapArea(r1, r2, mid) > targetArea) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

export type HexLayoutPreset =
  | 'auto_hex'
  | 'us_states'
  | 'japan_prefectures'
  | 'world_countries';

interface HexGeoEntry {
  row: number;
  col: number;
  abbr: string;
  aliases: string[];
}

const US_STATE_HEX: HexGeoEntry[] = [
  { row: 0, col: 0, abbr: 'AK', aliases: ['alaska'] },
  { row: 0, col: 10, abbr: 'ME', aliases: ['maine'] },
  { row: 1, col: 9, abbr: 'VT', aliases: ['vermont'] },
  { row: 1, col: 10, abbr: 'NH', aliases: ['new hampshire'] },
  { row: 2, col: 0, abbr: 'WA', aliases: ['washington'] },
  { row: 2, col: 1, abbr: 'ID', aliases: ['idaho'] },
  { row: 2, col: 2, abbr: 'MT', aliases: ['montana'] },
  { row: 2, col: 3, abbr: 'ND', aliases: ['north dakota'] },
  { row: 2, col: 4, abbr: 'MN', aliases: ['minnesota'] },
  { row: 2, col: 5, abbr: 'IL', aliases: ['illinois'] },
  { row: 2, col: 6, abbr: 'WI', aliases: ['wisconsin'] },
  { row: 2, col: 7, abbr: 'MI', aliases: ['michigan'] },
  { row: 2, col: 8, abbr: 'NY', aliases: ['new york'] },
  { row: 2, col: 9, abbr: 'MA', aliases: ['massachusetts'] },
  { row: 2, col: 10, abbr: 'RI', aliases: ['rhode island'] },
  { row: 3, col: 0, abbr: 'OR', aliases: ['oregon'] },
  { row: 3, col: 1, abbr: 'NV', aliases: ['nevada'] },
  { row: 3, col: 2, abbr: 'WY', aliases: ['wyoming'] },
  { row: 3, col: 3, abbr: 'SD', aliases: ['south dakota'] },
  { row: 3, col: 4, abbr: 'IA', aliases: ['iowa'] },
  { row: 3, col: 5, abbr: 'IN', aliases: ['indiana'] },
  { row: 3, col: 6, abbr: 'OH', aliases: ['ohio'] },
  { row: 3, col: 7, abbr: 'PA', aliases: ['pennsylvania'] },
  { row: 3, col: 8, abbr: 'NJ', aliases: ['new jersey'] },
  { row: 3, col: 9, abbr: 'CT', aliases: ['connecticut'] },
  { row: 4, col: 0, abbr: 'CA', aliases: ['california'] },
  { row: 4, col: 1, abbr: 'UT', aliases: ['utah'] },
  { row: 4, col: 2, abbr: 'CO', aliases: ['colorado'] },
  { row: 4, col: 3, abbr: 'NE', aliases: ['nebraska'] },
  { row: 4, col: 4, abbr: 'MO', aliases: ['missouri'] },
  { row: 4, col: 5, abbr: 'KY', aliases: ['kentucky'] },
  { row: 4, col: 6, abbr: 'WV', aliases: ['west virginia'] },
  { row: 4, col: 7, abbr: 'VA', aliases: ['virginia'] },
  { row: 4, col: 8, abbr: 'MD', aliases: ['maryland'] },
  { row: 4, col: 9, abbr: 'DE', aliases: ['delaware'] },
  { row: 5, col: 1, abbr: 'AZ', aliases: ['arizona'] },
  { row: 5, col: 2, abbr: 'NM', aliases: ['new mexico'] },
  { row: 5, col: 3, abbr: 'KS', aliases: ['kansas'] },
  { row: 5, col: 4, abbr: 'AR', aliases: ['arkansas'] },
  { row: 5, col: 5, abbr: 'TN', aliases: ['tennessee'] },
  { row: 5, col: 6, abbr: 'NC', aliases: ['north carolina'] },
  { row: 5, col: 7, abbr: 'SC', aliases: ['south carolina'] },
  { row: 5, col: 8, abbr: 'DC', aliases: ['district of columbia'] },
  { row: 6, col: 3, abbr: 'OK', aliases: ['oklahoma'] },
  { row: 6, col: 4, abbr: 'LA', aliases: ['louisiana'] },
  { row: 6, col: 5, abbr: 'MS', aliases: ['mississippi'] },
  { row: 6, col: 6, abbr: 'AL', aliases: ['alabama'] },
  { row: 6, col: 7, abbr: 'GA', aliases: ['georgia'] },
  { row: 7, col: 0, abbr: 'HI', aliases: ['hawaii'] },
  { row: 7, col: 3, abbr: 'TX', aliases: ['texas'] },
  { row: 7, col: 8, abbr: 'FL', aliases: ['florida'] },
];

const JP_PREF_HEX: HexGeoEntry[] = [
  { row: 0, col: 8, abbr: '北海道', aliases: ['hokkaido', '北海道'] },
  { row: 1, col: 8, abbr: '青森', aliases: ['aomori', '青森県', '青森'] },
  { row: 2, col: 7, abbr: '秋田', aliases: ['akita', '秋田県', '秋田'] },
  { row: 2, col: 8, abbr: '岩手', aliases: ['iwate', '岩手県', '岩手'] },
  { row: 3, col: 7, abbr: '山形', aliases: ['yamagata', '山形県', '山形'] },
  { row: 3, col: 8, abbr: '宮城', aliases: ['miyagi', '宮城県', '宮城'] },
  { row: 4, col: 6, abbr: '新潟', aliases: ['niigata', '新潟県', '新潟'] },
  { row: 4, col: 7, abbr: '福島', aliases: ['fukushima', '福島県', '福島'] },
  { row: 4, col: 8, abbr: '茨城', aliases: ['ibaraki', '茨城県', '茨城'] },
  { row: 5, col: 4, abbr: '石川', aliases: ['ishikawa', '石川県', '石川'] },
  { row: 5, col: 5, abbr: '富山', aliases: ['toyama', '富山県', '富山'] },
  { row: 5, col: 6, abbr: '群馬', aliases: ['gunma', '群馬県', '群馬'] },
  { row: 5, col: 7, abbr: '栃木', aliases: ['tochigi', '栃木県', '栃木'] },
  { row: 5, col: 8, abbr: '千葉', aliases: ['chiba', '千葉県', '千葉'] },
  { row: 6, col: 4, abbr: '福井', aliases: ['fukui', '福井県', '福井'] },
  { row: 6, col: 5, abbr: '岐阜', aliases: ['gifu', '岐阜県', '岐阜'] },
  { row: 6, col: 6, abbr: '長野', aliases: ['nagano', '長野県', '長野'] },
  { row: 6, col: 7, abbr: '埼玉', aliases: ['saitama', '埼玉県', '埼玉'] },
  { row: 6, col: 8, abbr: '東京', aliases: ['tokyo', '東京都', '東京'] },
  { row: 7, col: 2, abbr: '島根', aliases: ['shimane', '島根県', '島根'] },
  { row: 7, col: 3, abbr: '鳥取', aliases: ['tottori', '鳥取県', '鳥取'] },
  { row: 7, col: 4, abbr: '京都', aliases: ['kyoto', '京都府', '京都'] },
  { row: 7, col: 5, abbr: '滋賀', aliases: ['shiga', '滋賀県', '滋賀'] },
  { row: 7, col: 6, abbr: '山梨', aliases: ['yamanashi', '山梨県', '山梨'] },
  {
    row: 7,
    col: 7,
    abbr: '神奈川',
    aliases: ['kanagawa', '神奈川県', '神奈川'],
  },
  { row: 8, col: 1, abbr: '山口', aliases: ['yamaguchi', '山口県', '山口'] },
  { row: 8, col: 2, abbr: '広島', aliases: ['hiroshima', '広島県', '広島'] },
  { row: 8, col: 3, abbr: '岡山', aliases: ['okayama', '岡山県', '岡山'] },
  { row: 8, col: 4, abbr: '兵庫', aliases: ['hyogo', '兵庫県', '兵庫'] },
  { row: 8, col: 5, abbr: '愛知', aliases: ['aichi', '愛知県', '愛知'] },
  { row: 8, col: 6, abbr: '静岡', aliases: ['shizuoka', '静岡県', '静岡'] },
  { row: 9, col: 3, abbr: '香川', aliases: ['kagawa', '香川県', '香川'] },
  { row: 9, col: 4, abbr: '大阪', aliases: ['osaka', '大阪府', '大阪'] },
  { row: 9, col: 5, abbr: '奈良', aliases: ['nara', '奈良県', '奈良'] },
  { row: 9, col: 6, abbr: '三重', aliases: ['mie', '三重県', '三重'] },
  { row: 10, col: 0, abbr: '長崎', aliases: ['nagasaki', '長崎県', '長崎'] },
  { row: 10, col: 1, abbr: '佐賀', aliases: ['saga', '佐賀県', '佐賀'] },
  { row: 10, col: 2, abbr: '福岡', aliases: ['fukuoka', '福岡県', '福岡'] },
  { row: 10, col: 3, abbr: '愛媛', aliases: ['ehime', '愛媛県', '愛媛'] },
  { row: 10, col: 4, abbr: '徳島', aliases: ['tokushima', '徳島県', '徳島'] },
  {
    row: 10,
    col: 5,
    abbr: '和歌山',
    aliases: ['wakayama', '和歌山県', '和歌山'],
  },
  { row: 11, col: 0, abbr: '熊本', aliases: ['kumamoto', '熊本県', '熊本'] },
  { row: 11, col: 1, abbr: '大分', aliases: ['oita', '大分県', '大分'] },
  { row: 11, col: 3, abbr: '高知', aliases: ['kochi', '高知県', '高知'] },
  {
    row: 12,
    col: 0,
    abbr: '鹿児島',
    aliases: ['kagoshima', '鹿児島県', '鹿児島'],
  },
  { row: 12, col: 1, abbr: '宮崎', aliases: ['miyazaki', '宮崎県', '宮崎'] },
  { row: 13, col: 0, abbr: '沖縄', aliases: ['okinawa', '沖縄県', '沖縄'] },
];

const WORLD_HEX: HexGeoEntry[] = [
  { row: 0, col: 1, abbr: 'CA', aliases: ['can', 'canada'] },
  { row: 0, col: 5, abbr: 'NO', aliases: ['nor', 'norway'] },
  { row: 0, col: 6, abbr: 'SE', aliases: ['swe', 'sweden'] },
  { row: 0, col: 7, abbr: 'FI', aliases: ['fin', 'finland'] },
  {
    row: 0,
    col: 8,
    abbr: 'RU',
    aliases: ['rus', 'russia', 'russian federation'],
  },
  {
    row: 1,
    col: 1,
    abbr: 'US',
    aliases: ['usa', 'united states', 'united states of america'],
  },
  {
    row: 1,
    col: 4,
    abbr: 'UK',
    aliases: ['gb', 'gbr', 'united kingdom', 'great britain'],
  },
  { row: 1, col: 5, abbr: 'DE', aliases: ['deu', 'germany'] },
  { row: 1, col: 6, abbr: 'PL', aliases: ['pol', 'poland'] },
  {
    row: 1,
    col: 7,
    abbr: 'KR',
    aliases: ['kor', 'south korea', 'korea, republic of'],
  },
  { row: 1, col: 8, abbr: 'JP', aliases: ['jpn', 'japan', '日本'] },
  { row: 2, col: 1, abbr: 'MX', aliases: ['mex', 'mexico'] },
  { row: 2, col: 4, abbr: 'FR', aliases: ['fra', 'france'] },
  { row: 2, col: 5, abbr: 'IT', aliases: ['ita', 'italy'] },
  { row: 2, col: 6, abbr: 'TR', aliases: ['tur', 'turkey'] },
  { row: 2, col: 7, abbr: 'CN', aliases: ['chn', 'china'] },
  { row: 2, col: 8, abbr: 'TW', aliases: ['twn', 'taiwan'] },
  { row: 3, col: 2, abbr: 'CO', aliases: ['col', 'colombia'] },
  { row: 3, col: 4, abbr: 'ES', aliases: ['esp', 'spain'] },
  { row: 3, col: 5, abbr: 'EG', aliases: ['egy', 'egypt'] },
  { row: 3, col: 6, abbr: 'SA', aliases: ['sau', 'saudi arabia'] },
  { row: 3, col: 7, abbr: 'IN', aliases: ['ind', 'india'] },
  { row: 3, col: 8, abbr: 'LA', aliases: ['lao', 'laos', 'lao pdr'] },
  { row: 3, col: 9, abbr: 'VN', aliases: ['vnm', 'vietnam', 'viet nam'] },
  { row: 4, col: 2, abbr: 'PE', aliases: ['per', 'peru'] },
  { row: 4, col: 3, abbr: 'BR', aliases: ['bra', 'brazil'] },
  { row: 4, col: 5, abbr: 'NG', aliases: ['nga', 'nigeria'] },
  { row: 4, col: 6, abbr: 'KE', aliases: ['ken', 'kenya'] },
  { row: 4, col: 8, abbr: 'TH', aliases: ['tha', 'thailand'] },
  { row: 4, col: 9, abbr: 'PH', aliases: ['phl', 'philippines'] },
  { row: 5, col: 2, abbr: 'CL', aliases: ['chl', 'chile'] },
  { row: 5, col: 3, abbr: 'AR', aliases: ['arg', 'argentina'] },
  { row: 5, col: 6, abbr: 'ZA', aliases: ['zaf', 'south africa'] },
  { row: 5, col: 8, abbr: 'MY', aliases: ['mys', 'malaysia'] },
  { row: 5, col: 9, abbr: 'SG', aliases: ['sgp', 'singapore'] },
  { row: 6, col: 8, abbr: 'ID', aliases: ['idn', 'indonesia'] },
  { row: 6, col: 9, abbr: 'AU', aliases: ['aus', 'australia'] },
  { row: 6, col: 10, abbr: 'NZ', aliases: ['nzl', 'new zealand'] },
];

export interface HexTileCell {
  key: string;
  label: string;
  abbr: string;
  row: number;
  col: number;
  value: number | null;
  filters: Record<string, string>;
}

export function resolveHexCartogramLayout(
  rows: DataRecord[],
  regionCol: string,
  metricCol: string,
  preset: HexLayoutPreset,
  explicitColKey?: string,
  explicitRowKey?: string,
): HexTileCell[] {
  const agg = new Map<
    string,
    { label: string; value: number; col?: number; row?: number }
  >();

  rows.forEach(r => {
    const label = String(r[regionCol] ?? '').trim();
    if (!label) return;
    const val = (metricCol ? readFiniteNumber(r[metricCol]) : null) ?? 1;
    const prev = agg.get(label);
    const eCol = explicitColKey ? readFiniteNumber(r[explicitColKey]) : null;
    const eRow = explicitRowKey ? readFiniteNumber(r[explicitRowKey]) : null;
    if (!prev) {
      agg.set(label, {
        label,
        value: val,
        col: eCol ?? undefined,
        row: eRow ?? undefined,
      });
    } else {
      prev.value += val;
    }
  });

  const catalog =
    preset === 'us_states'
      ? US_STATE_HEX
      : preset === 'japan_prefectures'
        ? JP_PREF_HEX
        : preset === 'world_countries'
          ? WORLD_HEX
          : null;

  if (catalog && !explicitColKey && !explicitRowKey) {
    const valByNorm = new Map<string, { label: string; value: number }>();
    agg.forEach(item => {
      valByNorm.set(item.label.toLowerCase(), {
        label: item.label,
        value: item.value,
      });
    });

    const cells: HexTileCell[] = [];
    const matchedLabels = new Set<string>();
    catalog.forEach(entry => {
      const hit =
        valByNorm.get(entry.abbr.toLowerCase()) ??
        entry.aliases.map(a => valByNorm.get(a.toLowerCase())).find(Boolean);
      if (hit) matchedLabels.add(hit.label);
      cells.push({
        key: hit?.label ?? entry.abbr,
        label: hit?.label ?? entry.abbr,
        abbr: entry.abbr,
        row: entry.row,
        col: entry.col,
        value: hit ? hit.value : null,
        filters: hit ? { [regionCol]: hit.label } : {},
      });
    });

    // If user selected a non-geo column with preset selected, append unmatched cleanly
    if (matchedLabels.size === 0 && agg.size > 0) {
      return resolveHexCartogramLayout(rows, regionCol, metricCol, 'auto_hex');
    }
    return cells;
  }

  const items = [...agg.values()].sort((a, b) => b.value - a.value);
  const colsCount = Math.max(2, Math.ceil(Math.sqrt(items.length * 1.3)));

  return items.map((item, idx) => {
    const row = item.row !== undefined ? item.row : Math.floor(idx / colsCount);
    const col = item.col !== undefined ? item.col : idx % colsCount;
    const trimmed = item.label.trim();
    const cleaned = trimmed.replace(
      /[^A-Za-z0-9\u3040-\u30ff\u4e00-\u9faf\u0e00-\u0e7f]/g,
      '',
    );
    const abbr =
      trimmed.length <= 6
        ? trimmed
        : cleaned.length <= 6
          ? cleaned
          : `${cleaned.slice(0, 3)}…${cleaned.slice(-3)}`;
    return {
      key: item.label,
      label: item.label,
      abbr: abbr || trimmed.slice(0, 4),
      row,
      col,
      value: item.value,
      filters: { [regionCol]: item.label },
    };
  });
}

export type NarrativeLang = 'en' | 'th' | 'ja';

export interface NarrativeResult {
  headline: string;
  bullets: Array<{
    tag: string;
    text: string;
    filterCol?: string;
    filterVal?: string;
  }>;
  kpis: Array<{ label: string; value: number }>;
}

/** Deterministic statistical narrator producing multi-language insights from live query rows. */
export function generateSmartNarrative(
  rows: DataRecord[],
  metricLabels: string[],
  dimLabels: string[],
  lang: NarrativeLang,
  formatVal: (v: number) => string,
  maxBullets = 5,
): NarrativeResult {
  if (!rows.length || !metricLabels.length) {
    return {
      headline:
        lang === 'th'
          ? 'ไม่พบข้อมูลสำหรับตัวกรองปัจจุบัน'
          : lang === 'ja'
            ? '現在のフィルター条件ではデータがありません。'
            : 'No data returned under the active filters.',
      bullets: [],
      kpis: [],
    };
  }

  const primaryMetric = metricLabels[0];
  const primaryDim = dimLabels[0];
  const totals = metricLabels.map(m => ({
    label: m,
    value: rows.reduce((acc, r) => acc + (readFiniteNumber(r[m]) ?? 0), 0),
  }));

  const rowVals = rows
    .map(r => ({
      label: primaryDim ? String(r[primaryDim] ?? '(Blank)') : primaryMetric,
      rawVal: primaryDim ? r[primaryDim] : undefined,
      value: readFiniteNumber(r[primaryMetric]),
    }))
    .filter(
      (item): item is { label: string; rawVal: any; value: number } =>
        item.value !== null,
    );

  const stats = computeSampleStats(rowVals.map(r => r.value));
  const totalVal = totals[0]?.value ?? 0;
  const sorted = [...rowVals].sort((a, b) => b.value - a.value);
  const top = sorted[0];
  const runnerUp = sorted[1];
  const bottom = sorted[sorted.length - 1];

  const topSharePct =
    top && Math.abs(totalVal) > 1e-9 ? (top.value / totalVal) * 100 : 0;
  const top2Sum = (top?.value ?? 0) + (runnerUp?.value ?? 0);
  const top2SharePct =
    sorted.length >= 2 && Math.abs(totalVal) > 1e-9
      ? (top2Sum / totalVal) * 100
      : topSharePct;

  const bullets: NarrativeResult['bullets'] = [];

  if (top) {
    const shareStr = `${topSharePct.toFixed(1)}%`;
    bullets.push({
      tag: lang === 'th' ? 'อันดับ 1' : lang === 'ja' ? 'トップ' : 'Leader',
      filterCol: primaryDim,
      filterVal: top.rawVal !== undefined ? String(top.rawVal) : undefined,
      text:
        lang === 'th'
          ? `${top.label} มียอด ${primaryMetric} สูงสุดที่ ${formatVal(top.value)} (คิดเป็น ${shareStr} ของทั้งหมด ${formatVal(totalVal)})`
          : lang === 'ja'
            ? `「${top.label}」の ${primaryMetric} が最大で ${formatVal(top.value)}（全体 ${formatVal(totalVal)} の ${shareStr}）を占めています。`
            : `${top.label} leads ${primaryMetric} at ${formatVal(top.value)} (${shareStr} of the ${formatVal(totalVal)} total).`,
    });
  }

  if (runnerUp && top) {
    const gap = top.value - runnerUp.value;
    bullets.push({
      tag:
        lang === 'th'
          ? 'การกระจุกตัว'
          : lang === 'ja'
            ? '集中度'
            : 'Concentration',
      text:
        lang === 'th'
          ? `2 อันดับแรก (${top.label} และ ${runnerUp.label}) รวมกันคิดเป็น ${top2SharePct.toFixed(1)}% โดยห่างจากอันดับ 2 อยู่ ${formatVal(gap)}`
          : lang === 'ja'
            ? `上位2項目（${top.label}・${runnerUp.label}）で全体の ${top2SharePct.toFixed(1)}% を占め、1位と2位の差は ${formatVal(gap)} です。`
            : `Top 2 contributors (${top.label}, ${runnerUp.label}) account for ${top2SharePct.toFixed(1)}% of total, with a ${formatVal(gap)} lead over #2.`,
    });
  }

  if (stats && sorted.length > 2 && bottom) {
    bullets.push({
      tag:
        lang === 'th' ? 'การกระจาย' : lang === 'ja' ? '分布' : 'Distribution',
      filterCol: primaryDim,
      filterVal:
        bottom.rawVal !== undefined ? String(bottom.rawVal) : undefined,
      text:
        lang === 'th'
          ? `ค่าเฉลี่ยต่อรายการอยู่ที่ ${formatVal(stats.mean)} (มัธยฐาน ${formatVal(stats.median)}) และต่ำสุดคือ ${bottom.label} ที่ ${formatVal(bottom.value)}`
          : lang === 'ja'
            ? `平均値は ${formatVal(stats.mean)}（中央値 ${formatVal(stats.median)}）、最小は「${bottom.label}」の ${formatVal(bottom.value)} です。`
            : `Average across ${stats.count} groups is ${formatVal(stats.mean)} (median ${formatVal(stats.median)}), lowest at ${bottom.label} (${formatVal(bottom.value)}).`,
    });
  }

  // Chronological delta if rows follow an increasing series (first vs last)
  if (
    rowVals.length >= 2 &&
    rowVals[0].label !== rowVals[rowVals.length - 1].label
  ) {
    const first = rowVals[0];
    const last = rowVals[rowVals.length - 1];
    if (Math.abs(first.value) > 1e-9) {
      const chgPct = ((last.value - first.value) / Math.abs(first.value)) * 100;
      const dir = chgPct >= 0 ? '+' : '';
      bullets.push({
        tag:
          lang === 'th' ? 'ส่วนต่างช่วง' : lang === 'ja' ? '変化率' : 'Span Delta',
        text:
          lang === 'th'
            ? `จาก ${first.label} (${formatVal(first.value)}) ถึง ${last.label} (${formatVal(last.value)}) เปลี่ยนแปลง ${dir}${chgPct.toFixed(1)}%`
            : lang === 'ja'
              ? `${first.label}（${formatVal(first.value)}）から ${last.label}（${formatVal(last.value)}）への変化率は ${dir}${chgPct.toFixed(1)}% です。`
              : `From ${first.label} (${formatVal(first.value)}) to ${last.label} (${formatVal(last.value)}) represents a ${dir}${chgPct.toFixed(1)}% shift.`,
      });
    }
  }

  if (stats && stats.count >= 4 && stats.sd > 1e-9) {
    const outliers = sorted.filter(
      item => item.value > stats.mean + 1.6 * stats.sd,
    );
    if (outliers.length > 0) {
      const names = outliers
        .slice(0, 2)
        .map(o => o.label)
        .join(', ');
      bullets.push({
        tag: lang === 'th' ? 'ค่าผิดปกติ' : lang === 'ja' ? '外れ値' : 'Outliers',
        text:
          lang === 'th'
            ? `พบค่าสูงกว่าปกติ (> 1.6 SD): ${names}`
            : lang === 'ja'
              ? `統計的な高外れ値（平均 + 1.6 SD 超）: ${names}`
              : `Statistical high outlier detected (> 1.6 SD above mean): ${names}.`,
      });
    }
  }

  const headline =
    lang === 'th'
      ? `สรุปข้อมูล ${primaryMetric}: ยอดรวม ${formatVal(totalVal)} จาก ${rowVals.length} รายการ`
      : lang === 'ja'
        ? `${primaryMetric} サマリー：${rowVals.length}件合計 ${formatVal(totalVal)}`
        : `${primaryMetric} Summary: ${formatVal(totalVal)} across ${rowVals.length} items`;

  return {
    headline,
    bullets: bullets.slice(0, Math.max(1, maxBullets)),
    kpis: totals,
  };
}
