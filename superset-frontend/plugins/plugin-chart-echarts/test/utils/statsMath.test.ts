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
import {
  circleOverlapArea,
  computeErrorInterval,
  computeMarimekkoLayout,
  computeSampleStats,
  computeStreamBaseline,
  computeViolinDistribution,
  computeWaffleAllocation,
  generateSmartNarrative,
  resolveHexCartogramLayout,
  solveCircleDistanceForOverlap,
  solveVennData,
} from '../../src/utils/statsMath';

test('computeSampleStats and computeViolinDistribution produce quartiles and positive KDE curve', () => {
  const dist = computeViolinDistribution([10, 12, 12, 14, 18, 22, 30], 24, 1.0);
  expect(dist).not.toBeNull();
  expect(dist!.stats.count).toBe(7);
  expect(dist!.stats.median).toBe(14);
  expect(dist!.stats.q1).toBeLessThanOrEqual(dist!.stats.median);
  expect(dist!.stats.q3).toBeGreaterThanOrEqual(dist!.stats.median);
  expect(dist!.curve).toHaveLength(24);
  expect(dist!.curve.every(p => p.density >= 0)).toBe(true);

  const single = computeSampleStats([42]);
  expect(single?.mean).toBe(42);
  expect(single?.sd).toBe(0);
});

test('computeErrorInterval computes CI95, SD, SE and MinMax bounds', () => {
  const vals = [10, 12, 14, 16, 18];
  const ci = computeErrorInterval(vals, 'ci95')!;
  expect(ci.center).toBeCloseTo(14);
  expect(ci.upper).toBeGreaterThan(ci.center);
  expect(ci.lower).toBeLessThan(ci.center);

  const mm = computeErrorInterval(vals, 'minmax')!;
  expect(mm.lower).toBe(10);
  expect(mm.upper).toBe(18);
});

test('computeStreamBaseline centers silhouette around 0 and computes wiggle layers', () => {
  const sil = computeStreamBaseline(
    [
      [10, 20, 10],
      [10, 10, 20],
    ],
    'silhouette',
  );
  expect(sil.lower[0][0] + sil.upper[1][0]).toBeCloseTo(0);
  expect(sil.lower[0][1] + sil.upper[1][1]).toBeCloseTo(0);

  const wig = computeStreamBaseline(
    [
      [10, 20, 10],
      [10, 10, 20],
    ],
    'wiggle',
  );
  expect(wig.upper[1][1] - wig.lower[0][1]).toBeCloseTo(30);
});

test('computeMarimekkoLayout allocates 0..100% column widths and stacked tiles', () => {
  const res = computeMarimekkoLayout(
    [
      {
        key: 'North',
        label: 'North',
        filters: { region: 'North' },
        widthValue: 60,
        stacks: { A: 30, B: 30 },
      },
      {
        key: 'South',
        label: 'South',
        filters: { region: 'South' },
        widthValue: 40,
        stacks: { A: 10, B: 30 },
      },
    ],
    ['A', 'B'],
    true,
  );
  expect(res.colBands[0].x0).toBeCloseTo(0);
  expect(res.colBands[0].x1).toBeCloseTo(60);
  expect(res.colBands[1].x1).toBeCloseTo(100);
  expect(res.tiles).toHaveLength(4);
  expect(res.tiles[0].cellColPct).toBeCloseTo(50);
});

test('computeWaffleAllocation sums strictly to totalCells via Hamilton largest remainder', () => {
  const alloc = computeWaffleAllocation(
    [
      { key: 'a', label: 'A', value: 33.3 },
      { key: 'b', label: 'B', value: 33.3 },
      { key: 'c', label: 'C', value: 33.4 },
    ],
    100,
  );
  expect(alloc.reduce((s, x) => s + x.cells, 0)).toBe(100);
});

test('solveVennData resolves entity co-occurrence Jaccard and distance solver matches target area', () => {
  const venn = solveVennData(
    [
      { dept: 'Eng', pj: 'P1' },
      { dept: 'Design', pj: 'P1' },
      { dept: 'Eng', pj: 'P2' },
      { dept: 'Design', pj: 'P3' },
    ],
    'dept',
    '',
    'pj',
  );
  expect(venn.sets).toHaveLength(2);
  expect(venn.jaccardPct).toBeCloseTo((1 / 3) * 100, 1);

  const d = solveCircleDistanceForOverlap(40, 40, Math.PI * 40 * 40 * 0.25);
  const actualArea = circleOverlapArea(40, 40, d);
  expect(actualArea).toBeCloseTo(Math.PI * 40 * 40 * 0.25, -1);
});

test('resolveHexCartogramLayout places US States and falls back cleanly for non-geo regions', () => {
  const us = resolveHexCartogramLayout(
    [
      { state: 'CA', rev: 500 },
      { state: 'Texas', rev: 420 },
    ],
    'state',
    'rev',
    'us_states',
  );
  expect(us.length).toBeGreaterThanOrEqual(50);
  expect(us.find(c => c.abbr === 'CA')?.value).toBe(500);
  expect(us.find(c => c.abbr === 'TX')?.value).toBe(420);

  const custom = resolveHexCartogramLayout(
    [
      { dept: 'Sales', hrs: 120 },
      { dept: 'R&D', hrs: 300 },
    ],
    'dept',
    'hrs',
    'us_states',
  );
  expect(custom).toHaveLength(2);
  expect(custom[0].key).toBe('R&D');
});

test('generateSmartNarrative emits headline, KPIs, outliers, and translations', () => {
  const rows = [
    { month: '2026-01', dept: 'Alpha', hours: 100 },
    { month: '2026-02', dept: 'Beta', hours: 105 },
    { month: '2026-03', dept: 'Gamma', hours: 110 },
    { month: '2026-04', dept: 'Delta', hours: 115 },
    { month: '2026-05', dept: 'Epsilon', hours: 120 },
    { month: '2026-06', dept: 'Zeta', hours: 950 },
  ];
  const en = generateSmartNarrative(
    rows,
    ['hours'],
    ['month', 'dept'],
    'en',
    v => String(v),
    5,
  );
  expect(en.headline).toContain('1500');
  expect(en.bullets.some(b => b.tag === 'Outliers')).toBe(true);
  const th = generateSmartNarrative(
    rows,
    ['hours'],
    ['dept'],
    'th',
    v => String(v),
    4,
  );
  const ja = generateSmartNarrative(
    rows,
    ['hours'],
    ['dept'],
    'ja',
    v => String(v),
    4,
  );
  expect(th.headline.length).toBeGreaterThan(10);
  expect(ja.headline.length).toBeGreaterThan(10);
});
