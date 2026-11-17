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
import type { SeriesOption } from 'echarts';
import {
  computeReferenceBand,
  computeReferenceLines,
  computeTrendPredictions,
  isTrendSeriesId,
  linearTrend,
  parseReferenceConstants,
  toTranslucentColor,
  withReferenceAnalytics,
} from '../../src/utils/referenceLines';

const base = {
  statistics: [] as string[],
  constants: [] as number[],
  scope: 'all' as const,
  showLabels: true,
  showTrendLine: false,
  isHorizontal: false,
  observationCount: 2,
  formatValue: (value: number) => value.toFixed(1),
};

const makeSeries = (): SeriesOption[] => [
  {
    type: 'bar',
    id: 'A',
    name: 'A',
    itemStyle: { color: '#111111' },
    data: [
      ['x1', 10],
      ['x2', 20],
      ['x3', 30],
    ],
  },
  {
    type: 'bar',
    id: 'B',
    name: 'B',
    data: [
      ['x1', 2],
      ['x2', null],
      ['x3', 6],
    ],
  },
  // an annotation series: never analysed
  { type: 'line', id: 'Formula', name: 'Formula', data: [['x1', 999]] },
];

type MarkLine = {
  data: { name: string; yAxis?: number; xAxis?: number }[];
  label: { show: boolean; formatter: (p: object) => string };
  lineStyle: { color?: string };
};
const markLineOf = (series: SeriesOption) =>
  (series as { markLine?: MarkLine }).markLine;

test('parseReferenceConstants reads numbers separated by commas, spaces or semicolons', () => {
  expect(parseReferenceConstants('100, 250.5;-3  7')).toEqual([
    100, 250.5, -3, 7,
  ]);
  expect(parseReferenceConstants('abc, 5, ')).toEqual([5]);
  expect(parseReferenceConstants('')).toEqual([]);
  expect(parseReferenceConstants(undefined)).toEqual([]);
  expect(parseReferenceConstants(42)).toEqual([42]);
});

test('computeReferenceLines gives the statistics in a fixed order, then the constants', () => {
  expect(
    computeReferenceLines(
      [4, 1, 3, 2],
      ['max', 'median', 'average', 'min'],
      [9],
    ),
  ).toEqual([
    { label: 'Average', value: 2.5 },
    { label: 'Median', value: 2.5 },
    { label: 'Minimum', value: 1 },
    { label: 'Maximum', value: 4 },
    { label: 'Constant', value: 9 },
  ]);
  expect(computeReferenceLines([5, 1, 3], ['median'])).toEqual([
    { label: 'Median', value: 3 },
  ]);
});

test('computeReferenceLines ignores unknown statistics and non-finite values, and keeps constants without data', () => {
  expect(computeReferenceLines([NaN, 2, Infinity], ['average', 'p99'])).toEqual(
    [{ label: 'Average', value: 2 }],
  );
  expect(computeReferenceLines([], ['average'], [7])).toEqual([
    { label: 'Constant', value: 7 },
  ]);
});

test('linearTrend fits a straight line and declines when none is defined', () => {
  const fit = linearTrend([
    [0, 1],
    [1, 3],
    [2, 5],
  ]);
  expect(fit?.slope).toBeCloseTo(2);
  expect(fit?.intercept).toBeCloseTo(1);
  expect(linearTrend([[1, 1]])).toBeNull();
  expect(
    linearTrend([
      [1, 1],
      [1, 5],
    ]),
  ).toBeNull();
  // points without a value are left out of the fit
  expect(
    linearTrend([
      [0, 0],
      [1, NaN],
      [2, 4],
    ])?.slope,
  ).toBeCloseTo(2);
});

test('withReferenceAnalytics returns the same list when nothing is asked for', () => {
  const series = makeSeries();
  expect(withReferenceAnalytics(series, base)).toBe(series);
});

test('withReferenceAnalytics marks one set of lines over all data series', () => {
  const series = makeSeries();
  const result = withReferenceAnalytics(series, {
    ...base,
    statistics: ['average', 'max'],
    constants: [15],
    neutralColor: '#888888',
  });
  expect(result).toHaveLength(3);
  const lines = markLineOf(result[0]) as MarkLine;
  // values of A and B together: 10, 20, 30, 2, 6 (the null is skipped)
  expect(lines.data).toEqual([
    { name: 'Average', yAxis: 13.6 },
    { name: 'Maximum', yAxis: 30 },
    { name: 'Constant', yAxis: 15 },
  ]);
  expect(lines.lineStyle.color).toBe('#888888');
  expect(lines.label.formatter({ name: 'Average', value: 13.6 })).toBe(
    'Average: 13.6',
  );
  expect(markLineOf(result[1])).toBeUndefined();
  expect(markLineOf(result[2])).toBeUndefined();
  // the input is untouched
  expect(markLineOf(series[0])).toBeUndefined();
});

test('withReferenceAnalytics marks each series with its own statistics and the constant once', () => {
  const result = withReferenceAnalytics(makeSeries(), {
    ...base,
    statistics: ['average'],
    constants: [15],
    scope: 'series',
    showLabels: false,
  });
  expect(markLineOf(result[0])?.data).toEqual([
    { name: 'A Average', yAxis: 20 },
    { name: 'A Constant', yAxis: 15 },
  ]);
  expect(markLineOf(result[1])?.data).toEqual([
    { name: 'B Average', yAxis: 4 },
  ]);
  // no explicit colour: the line takes the colour of its series
  expect(markLineOf(result[0])?.lineStyle.color).toBeUndefined();
  expect(markLineOf(result[0])?.label.show).toBe(false);
  expect(markLineOf(result[2])).toBeUndefined();
});

test('withReferenceAnalytics puts the line on the x axis of a horizontal chart', () => {
  const series: SeriesOption[] = [
    {
      type: 'bar',
      name: 'A',
      data: [
        [10, 'x1'],
        [30, 'x2'],
      ],
    },
  ];
  const result = withReferenceAnalytics(series, {
    ...base,
    statistics: ['average'],
    isHorizontal: true,
    observationCount: 1,
  });
  expect(markLineOf(result[0])?.data).toEqual([{ name: 'Average', xAxis: 20 }]);
});

test('withReferenceAnalytics adds a trend series per data series, before the annotations', () => {
  const result = withReferenceAnalytics(makeSeries(), {
    ...base,
    showTrendLine: true,
  });
  expect(result.map(item => item.name)).toEqual([
    'A',
    'B',
    'A (trend)',
    'B (trend)',
    'Formula',
  ]);
  const trendA = result[2] as {
    id: string;
    type: string;
    data: [string, number][];
    lineStyle: { color?: string; type: string };
    silent: boolean;
  };
  expect(trendA.type).toBe('line');
  expect(isTrendSeriesId(trendA.id)).toBe(true);
  expect(isTrendSeriesId('A')).toBe(false);
  // a category axis is fitted on positions: 10, 20, 30 is already a line
  expect(trendA.data.map(([x]) => x)).toEqual(['x1', 'x2', 'x3']);
  trendA.data.forEach(([, y], i) => expect(y).toBeCloseTo(10 + 10 * i));
  expect(trendA.lineStyle).toMatchObject({ color: '#111111', type: 'dashed' });
  expect(trendA.silent).toBe(true);
  // B has a gap: fitted through (0, 2) and (2, 6)
  const trendB = result[3] as { data: [string, number][] };
  expect(trendB.data[1][1]).toBeCloseTo(4);
});

test('withReferenceAnalytics fits a time axis on its timestamps and skips series with too few points', () => {
  const day = 86400000;
  const series: SeriesOption[] = [
    {
      type: 'line',
      name: 'T',
      data: [
        [0, 0],
        [day, 1],
        [4 * day, 4],
      ],
    },
    { type: 'line', name: 'One', data: [[0, 5]] },
    {
      type: 'line',
      name: 'T__yhat',
      data: [
        [0, 1],
        [day, 2],
      ],
    },
  ];
  const result = withReferenceAnalytics(series, {
    ...base,
    showTrendLine: true,
    observationCount: 3,
  });
  // one trend only: 'One' has a single point and '__yhat' is a forecast part
  expect(result.map(item => item.name)).toEqual([
    'T',
    'One',
    'T__yhat',
    'T (trend)',
  ]);
  const trend = result[3] as { data: [number, number][] };
  expect(trend.data[2][0]).toBe(4 * day);
  expect(trend.data[2][1]).toBeCloseTo(4);
});

test('computeReferenceLines computes P25, P75, P90 and P95 quantiles', () => {
  const lines = computeReferenceLines(
    [10, 20, 30, 40, 50],
    ['p25', 'p75', 'p90', 'p95'],
  );
  expect(lines).toEqual([
    { label: '25th percentile', value: 20 },
    { label: '75th percentile', value: 40 },
    { label: '90th percentile', value: 46 },
    { label: '95th percentile', value: 48 },
  ]);
});

test('computeReferenceBand handles min_max, iqr, stdev and custom bounds', () => {
  expect(computeReferenceBand([10, 20, 30, 40, 50], 'none')).toBeNull();
  expect(computeReferenceBand([10, 20, 30, 40, 50], 'min_max')).toEqual({
    label: 'Min - Max',
    low: 10,
    high: 50,
  });
  expect(computeReferenceBand([10, 20, 30, 40, 50], 'iqr')).toEqual({
    label: 'IQR (P25 - P75)',
    low: 20,
    high: 40,
  });
  const stdevBand = computeReferenceBand([10, 30], 'stdev');
  expect(stdevBand).toEqual({
    label: '±1 Std Dev',
    low: 10,
    high: 30,
  });
  expect(computeReferenceBand([], 'custom', [250, 100])).toEqual({
    label: 'Reference band',
    low: 100,
    high: 250,
  });
});

test('computeTrendPredictions supports logarithmic, exponential and moving average models', () => {
  const logPreds = computeTrendPredictions(
    [
      [1, 10],
      [Math.E, 20],
      [Math.E ** 2, 30],
    ],
    'logarithmic',
  );
  expect(logPreds).not.toBeNull();
  expect(logPreds![0]).toBeCloseTo(10);
  expect(logPreds![1]).toBeCloseTo(20);
  expect(logPreds![2]).toBeCloseTo(30);

  const expPreds = computeTrendPredictions(
    [
      [0, 10],
      [1, 20],
      [2, 40],
    ],
    'exponential',
  );
  expect(expPreds).not.toBeNull();
  expect(expPreds![0]).toBeCloseTo(10);
  expect(expPreds![1]).toBeCloseTo(20);
  expect(expPreds![2]).toBeCloseTo(40);

  const maPreds = computeTrendPredictions(
    [
      [0, 10],
      [1, 20],
      [2, 30],
      [3, 60],
    ],
    'moving_average',
    2,
  );
  expect(maPreds).toEqual([10, 15, 25, 45]);
});

test('withReferenceAnalytics attaches markArea band and non-linear trend series', () => {
  const result = withReferenceAnalytics(makeSeries(), {
    ...base,
    bandType: 'iqr',
    neutralColor: 'rgba(0, 0, 0, 0.65)',
    showTrendLine: true,
    trendLineModel: 'moving_average',
    trendLineWindow: 2,
  });
  const firstWithBand = result[0] as {
    markArea?: {
      itemStyle?: { color?: string };
      label?: { position?: string };
      data: [{ yAxis: number }, { yAxis: number }][];
    };
  };
  expect(firstWithBand.markArea?.itemStyle?.color).toBe('rgba(0, 0, 0, 0.1)');
  expect(firstWithBand.markArea?.label?.position).toBe('insideTopRight');
  expect(firstWithBand.markArea?.data[0]).toEqual([
    { yAxis: 6 },
    { yAxis: 20 },
  ]);
  expect(result.map(s => s.name)).toContain('A (MA(2))');
  expect(toTranslucentColor('#336699', 0.12)).toBe('rgba(51, 102, 153, 0.12)');
  expect(toTranslucentColor('rgba(12, 34, 56, 0.7)', 0.1)).toBe(
    'rgba(12, 34, 56, 0.1)',
  );
});

test('withReferenceAnalytics staggers overlapping markLine labels when values coincide', () => {
  const tiedSeries: SeriesOption[] = [
    {
      type: 'bar',
      id: 'Single',
      name: 'Single',
      data: [['x1', 100]],
    },
  ];
  const result = withReferenceAnalytics(tiedSeries, {
    ...base,
    statistics: ['average', 'p90'],
    observationCount: 1,
  });
  const ml = markLineOf(result[0]) as {
    data: { name: string; label?: { position?: string } }[];
  };
  expect(ml.data[0].label).toBeUndefined();
  expect(ml.data[1].label?.position).toBe('insideEndBottom');
});
