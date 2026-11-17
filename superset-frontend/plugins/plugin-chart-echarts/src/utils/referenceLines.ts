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
import { t } from '@apache-superset/core/translation';

/**
 * HSC customization: reference lines and trend lines for the bar, line, area,
 * scatter and step charts, like the Analytics pane of a Tableau sheet.
 *
 * A reference line marks a statistic of the values on screen (average, median,
 * minimum, maximum) or a constant the author typed. A trend line is the
 * least-squares straight line through one series. Both are drawn from the rows
 * the chart already holds, so changing them does not run the query again, and
 * they describe what is shown (after filters, row limits and rolling windows),
 * not the whole dataset.
 */
export const REFERENCE_STATISTICS = [
  'average',
  'median',
  'min',
  'max',
  'p25',
  'p75',
  'p90',
  'p95',
] as const;
export type ReferenceStatistic = (typeof REFERENCE_STATISTICS)[number];
export type ReferenceLineScope = 'all' | 'series';
export type ReferenceBandType = 'none' | 'min_max' | 'iqr' | 'stdev' | 'custom';
export type TrendLineModel =
  | 'linear'
  | 'logarithmic'
  | 'exponential'
  | 'moving_average';

export const TREND_SERIES_ID_SUFFIX = '__hsc_trend';

export interface ReferenceLine {
  label: string;
  value: number;
}

export interface ReferenceBand {
  label: string;
  low: number;
  high: number;
}

export const isTrendSeriesId = (id: unknown): boolean =>
  typeof id === 'string' && id.endsWith(TREND_SERIES_ID_SUFFIX);

const statisticLabel = (statistic: ReferenceStatistic): string =>
  ({
    average: t('Average'),
    median: t('Median'),
    min: t('Minimum'),
    max: t('Maximum'),
    p25: t('25th percentile'),
    p75: t('75th percentile'),
    p90: t('90th percentile'),
    p95: t('95th percentile'),
  })[statistic];

/** The numbers an author typed for constant lines: "100, 250.5" gives [100, 250.5]. */
export function parseReferenceConstants(text: unknown): number[] {
  if (typeof text === 'number') {
    return Number.isFinite(text) ? [text] : [];
  }
  if (typeof text !== 'string') {
    return [];
  }
  return text
    .split(/[,;\s]+/)
    .filter(part => part !== '')
    .map(Number)
    .filter(Number.isFinite);
}

/** Linearly interpolated quantile for a sorted non-empty array (`q` in [0, 1]). */
function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) {
    return sorted[lo];
  }
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * The lines for a set of values. Statistics need at least one value; constants
 * are drawn regardless. Unknown statistic names are ignored.
 */
export function computeReferenceLines(
  values: number[],
  statistics: readonly string[],
  constants: number[] = [],
): ReferenceLine[] {
  const finite = values.filter(Number.isFinite);
  const lines: ReferenceLine[] = [];
  if (finite.length > 0) {
    const sorted = [...finite].sort((a, b) => a - b);
    const compute: Record<ReferenceStatistic, () => number> = {
      average: () => finite.reduce((sum, v) => sum + v, 0) / finite.length,
      median: () => quantile(sorted, 0.5),
      min: () => sorted[0],
      max: () => sorted[sorted.length - 1],
      p25: () => quantile(sorted, 0.25),
      p75: () => quantile(sorted, 0.75),
      p90: () => quantile(sorted, 0.9),
      p95: () => quantile(sorted, 0.95),
    };
    REFERENCE_STATISTICS.forEach(statistic => {
      if (statistics.includes(statistic)) {
        lines.push({
          label: statisticLabel(statistic),
          value: compute[statistic](),
        });
      }
    });
  }
  constants.forEach(value => {
    lines.push({ label: t('Constant'), value });
  });
  return lines;
}

/**
 * Computes a shaded reference band for a set of finite values or explicit bounds.
 */
export function computeReferenceBand(
  values: number[],
  bandType: ReferenceBandType,
  customBounds?: [number | null | undefined, number | null | undefined],
): ReferenceBand | null {
  if (!bandType || bandType === 'none') {
    return null;
  }
  if (bandType === 'custom') {
    const [rawLo, rawHi] = customBounds ?? [];
    const lo = rawLo === null || rawLo === undefined ? NaN : Number(rawLo);
    const hi = rawHi === null || rawHi === undefined ? NaN : Number(rawHi);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      return null;
    }
    return {
      label: t('Reference band'),
      low: Math.min(lo, hi),
      high: Math.max(lo, hi),
    };
  }
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) {
    return null;
  }
  const sorted = [...finite].sort((a, b) => a - b);
  if (bandType === 'min_max') {
    return {
      label: t('Min - Max'),
      low: sorted[0],
      high: sorted[sorted.length - 1],
    };
  }
  if (bandType === 'iqr') {
    return {
      label: t('IQR (P25 - P75)'),
      low: quantile(sorted, 0.25),
      high: quantile(sorted, 0.75),
    };
  }
  if (bandType === 'stdev') {
    if (finite.length < 2) {
      return null;
    }
    const mean = finite.reduce((sum, v) => sum + v, 0) / finite.length;
    const variance =
      finite.reduce((sum, v) => sum + (v - mean) ** 2, 0) / finite.length;
    const sd = Math.sqrt(variance);
    return {
      label: t('±1 Std Dev'),
      low: mean - sd,
      high: mean + sd,
    };
  }
  return null;
}

/**
 * The least-squares line through the points. Returns null for fewer than two
 * points or when every point has the same x (no line is defined).
 */
export function linearTrend(
  points: [number, number][],
): { slope: number; intercept: number } | null {
  const usable = points.filter(
    ([x, y]) => Number.isFinite(x) && Number.isFinite(y),
  );
  const n = usable.length;
  if (n < 2) {
    return null;
  }
  const meanX = usable.reduce((sum, [x]) => sum + x, 0) / n;
  const meanY = usable.reduce((sum, [, y]) => sum + y, 0) / n;
  const sxx = usable.reduce((sum, [x]) => sum + (x - meanX) ** 2, 0);
  if (sxx === 0) {
    return null;
  }
  const sxy = usable.reduce(
    (sum, [x, y]) => sum + (x - meanX) * (y - meanY),
    0,
  );
  const slope = sxy / sxx;
  return { slope, intercept: meanY - slope * meanX };
}

/**
 * Computes fitted Y values for each `[x, y]` sample under the requested trend model.
 * Non-finite `y` entries yield `null` at that slot (e.g. moving average gaps) or are
 * interpolated when parametric models evaluate across every sample's `x`.
 */
export function computeTrendPredictions(
  points: [number, number][],
  model: TrendLineModel = 'linear',
  windowSize = 3,
): (number | null)[] | null {
  if (model === 'linear') {
    const fit = linearTrend(points);
    if (!fit) {
      return null;
    }
    return points.map(([x]) =>
      Number.isFinite(x) ? fit.intercept + fit.slope * x : null,
    );
  }
  if (model === 'logarithmic') {
    const logPoints: [number, number][] = points
      .filter(([x, y]) => Number.isFinite(x) && x > 0 && Number.isFinite(y))
      .map(([x, y]) => [Math.log(x), y]);
    const fit = linearTrend(logPoints);
    if (!fit) {
      return null;
    }
    return points.map(([x]) =>
      Number.isFinite(x) && x > 0
        ? fit.intercept + fit.slope * Math.log(x)
        : null,
    );
  }
  if (model === 'exponential') {
    const positiveY = points.filter(
      ([x, y]) => Number.isFinite(x) && Number.isFinite(y) && y > 0,
    );
    if (positiveY.length < 2) {
      return null;
    }
    // Center x on the first observation to keep exp/regression stable for epoch ms timestamps.
    const x0 = positiveY[0][0];
    const logYPoints: [number, number][] = positiveY.map(([x, y]) => [
      x - x0,
      Math.log(y),
    ]);
    const fit = linearTrend(logYPoints);
    if (!fit) {
      return null;
    }
    return points.map(([x]) => {
      if (!Number.isFinite(x)) {
        return null;
      }
      const exponent = Math.max(
        -500,
        Math.min(500, fit.intercept + fit.slope * (x - x0)),
      );
      const value = Math.exp(exponent);
      return Number.isFinite(value) ? value : null;
    });
  }
  if (model === 'moving_average') {
    const finiteCount = points.filter(([, y]) => Number.isFinite(y)).length;
    if (finiteCount < 2) {
      return null;
    }
    const w = Math.max(2, Math.round(windowSize || 3));
    return points.map((_, idx) => {
      const slice = points
        .slice(Math.max(0, idx - w + 1), idx + 1)
        .map(([, y]) => y)
        .filter(Number.isFinite);
      if (slice.length === 0) {
        return null;
      }
      return slice.reduce((sum, v) => sum + v, 0) / slice.length;
    });
  }
  return null;
}

const trendModelLabel = (model: TrendLineModel, windowSize: number): string =>
  ({
    linear: t('trend'),
    logarithmic: t('log trend'),
    exponential: t('exp trend'),
    moving_average: t(
      'MA(%s)',
      String(Math.max(2, Math.round(windowSize || 3))),
    ),
  })[model];

type Point = [unknown, unknown];

/** A series point as [x, y], whether it is a bare array or `{ value: [...] }`. */
function toPoint(datum: unknown): Point | null {
  const raw =
    datum && typeof datum === 'object' && !Array.isArray(datum)
      ? (datum as { value?: unknown }).value
      : datum;
  return Array.isArray(raw) && raw.length >= 2 ? [raw[0], raw[1]] : null;
}

const toNumber = (value: unknown): number =>
  typeof value === 'number'
    ? value
    : value instanceof Date
      ? value.getTime()
      : NaN;

export interface ReferenceAnalyticsOptions {
  /** Statistics to mark; see REFERENCE_STATISTICS. */
  statistics: readonly string[];
  /** Constant values to mark. */
  constants: number[];
  /** One set of lines/bands over every series, or one set per series. */
  scope: ReferenceLineScope;
  /** Write the name and value at the end of each line or band. */
  showLabels: boolean;
  /** Add a fitted trend line for each series. */
  showTrendLine: boolean;
  /** Trend model type when showTrendLine is true. */
  trendLineModel?: TrendLineModel;
  /** Window size for moving-average trend line. */
  trendLineWindow?: number;
  /** Shaded reference band (Min-Max, IQR, ±1 Std Dev, Custom). */
  bandType?: ReferenceBandType;
  /** Explicit `[low, high]` bounds when `bandType === 'custom'`. */
  bandBounds?: [number | null | undefined, number | null | undefined];
  /** Fill colour for the reference band. */
  bandColor?: string;
  /** Bars run sideways: values are on the x axis. */
  isHorizontal: boolean;
  /** Only the first N series are data; annotations follow them. */
  observationCount: number;
  /** Formats a value for a label. */
  formatValue: (value: number) => string;
  /** Colour of lines that belong to no single series. */
  neutralColor?: string;
}

const isForecastComponent = (name: unknown): boolean =>
  typeof name === 'string' && /__yhat(_lower|_upper)?$/.test(name);

/**
 * Converts a `#RGB`, `#RRGGBB`, `rgb(...)`, or `rgba(...)` color string into
 * an `rgba(r, g, b, opacity)` string suitable for translucent reference bands.
 */
export function toTranslucentColor(
  color: string | undefined,
  opacity = 0.1,
): string {
  const clamped = Math.max(0, Math.min(1, opacity));
  if (!color) {
    return `rgba(128, 128, 128, ${clamped})`;
  }
  const rgbMatch = color.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i,
  );
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${clamped})`;
  }
  const hexMatch = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hexMatch) {
    const raw = hexMatch[1];
    const full =
      raw.length === 3
        ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
        : raw.slice(0, 6);
    const r = Number.parseInt(full.slice(0, 2), 16);
    const g = Number.parseInt(full.slice(2, 4), 16);
    const b = Number.parseInt(full.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return `rgba(128, 128, 128, ${clamped})`;
}

/**
 * Returns the series with reference lines (`markLine`), reference bands
 * (`markArea`) attached, and trend series appended after the data series.
 * The input is not changed.
 */
export function withReferenceAnalytics(
  series: SeriesOption[],
  options: ReferenceAnalyticsOptions,
): SeriesOption[] {
  const {
    statistics,
    constants,
    scope,
    showLabels,
    showTrendLine,
    trendLineModel = 'linear',
    trendLineWindow = 3,
    bandType = 'none',
    bandBounds,
    bandColor,
    isHorizontal,
    observationCount,
    formatValue,
    neutralColor,
  } = options;
  const wantsLines = statistics.length > 0 || constants.length > 0;
  const wantsBand = bandType !== 'none';
  if (!wantsLines && !wantsBand && !showTrendLine) {
    return series;
  }
  const [axisIndex, valueIndex] = isHorizontal ? [1, 0] : [0, 1];
  const isObservation = (item: SeriesOption, index: number) =>
    index < observationCount &&
    Array.isArray(item.data) &&
    !isForecastComponent(item.name);
  const pointsOf = (item: SeriesOption): Point[] =>
    (item.data as unknown[])
      .map(toPoint)
      .filter((point): point is Point => point !== null);
  const valuesOf = (item: SeriesOption): number[] =>
    pointsOf(item)
      .map(point => point[valueIndex])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const observations = series.filter(isObservation);
  const multipleSeries = observations.length > 1;

  const markLine = (
    lines: ReferenceLine[],
    prefix: string,
    color?: string,
    valueSpan = 0,
  ) => {
    const threshold = Math.max(1e-9, Math.abs(valueSpan) * 0.02);
    const placed: number[] = [];
    const altPositions = ['insideEndBottom', 'insideStartTop', 'insideStartBottom'] as const;

    return {
      silent: true,
      symbol: 'none',
      animation: false,
      lineStyle: { type: 'dashed' as const, width: 1.5, ...(color && { color }) },
      label: {
        show: showLabels,
        position: 'insideEndTop' as const,
        ...(color && { color }),
        formatter: ({ name, value }: { name?: string; value?: unknown }) =>
          `${name}: ${formatValue(Number(value))}`,
      },
      data: lines.map(line => {
        const collisions = placed.filter(
          v => Math.abs(v - line.value) <= threshold,
        ).length;
        placed.push(line.value);
        const item: Record<string, unknown> = {
          name: prefix ? `${prefix} ${line.label}` : line.label,
          [isHorizontal ? 'xAxis' : 'yAxis']: line.value,
        };
        if (collisions > 0) {
          item.label = {
            position: altPositions[(collisions - 1) % altPositions.length],
          };
        }
        return item;
      }),
    };
  };

  const markArea = (band: ReferenceBand, prefix: string, color?: string) => ({
    silent: true,
    animation: false,
    itemStyle: {
      color: bandColor ?? toTranslucentColor(neutralColor, 0.1),
    },
    label: {
      show: showLabels,
      position: isHorizontal
        ? ('insideTop' as const)
        : ('insideTopRight' as const),
      ...(color && { color }),
      formatter: () => {
        const title = prefix ? `${prefix} ${band.label}` : band.label;
        return `${title}: ${formatValue(band.low)} - ${formatValue(band.high)}`;
      },
    },
    data: [
      [
        { [isHorizontal ? 'xAxis' : 'yAxis']: band.low },
        { [isHorizontal ? 'xAxis' : 'yAxis']: band.high },
      ],
    ],
  });

  const allValues =
    (wantsLines || wantsBand) && scope === 'all'
      ? observations.flatMap(valuesOf)
      : [];
  const allSpan =
    allValues.length > 0 ? Math.max(...allValues) - Math.min(...allValues) : 0;
  let sharedAnalyticsPlaced = false;

  const result: SeriesOption[] = series.map((item, index) => {
    if ((!wantsLines && !wantsBand) || !isObservation(item, index)) {
      return item;
    }
    if (scope === 'all') {
      if (sharedAnalyticsPlaced) {
        return item;
      }
      sharedAnalyticsPlaced = true;
      const lines = wantsLines
        ? computeReferenceLines(allValues, statistics, constants)
        : [];
      const band = wantsBand
        ? computeReferenceBand(allValues, bandType, bandBounds)
        : null;
      if (lines.length === 0 && !band) {
        return item;
      }
      return {
        ...item,
        ...(lines.length > 0 && {
          markLine: markLine(lines, '', neutralColor, allSpan),
        }),
        ...(band && { markArea: markArea(band, '', neutralColor) }),
      } as SeriesOption;
    }
    // per series: the statistics/band of that series, in its own colour;
    // constants and custom bands belong to the axis, so only the first series draws them
    const isFirstObs = item === observations[0];
    const seriesValues = valuesOf(item);
    const seriesSpan =
      seriesValues.length > 0
        ? Math.max(...seriesValues) - Math.min(...seriesValues)
        : 0;
    const ownConstants = isFirstObs ? constants : [];
    const lines = wantsLines
      ? computeReferenceLines(seriesValues, statistics, ownConstants)
      : [];
    const band =
      wantsBand && (bandType !== 'custom' || isFirstObs)
        ? computeReferenceBand(seriesValues, bandType, bandBounds)
        : null;
    if (lines.length === 0 && !band) {
      return item;
    }
    const prefix =
      multipleSeries && item.name !== undefined ? String(item.name) : '';
    const itemColor = (item as { itemStyle?: { color?: unknown } }).itemStyle
      ?.color;
    const textColor = typeof itemColor === 'string' ? itemColor : undefined;
    return {
      ...item,
      ...(lines.length > 0 && {
        markLine: markLine(lines, prefix, undefined, seriesSpan),
      }),
      ...(band && { markArea: markArea(band, prefix, textColor) }),
    } as SeriesOption;
  });

  if (!showTrendLine) {
    return result;
  }
  const trends: SeriesOption[] = [];
  observations.forEach(item => {
    const points = pointsOf(item);
    // A time or number axis is fitted on its values, a category axis on the
    // position of each category (1-based for log scale compatibility).
    const numericAxis = points.every(point =>
      Number.isFinite(toNumber(point[axisIndex])),
    );
    const rawNumericXs = numericAxis
      ? points.map(point => toNumber(point[axisIndex]))
      : [];
    const isEpochScale =
      numericAxis &&
      rawNumericXs.length > 1 &&
      rawNumericXs.every(
        (x, i) => points[i][axisIndex] instanceof Date || Math.abs(x) >= 1e10,
      );
    const minEpoch = isEpochScale ? Math.min(...rawNumericXs) : 0;
    const maxEpoch = isEpochScale ? Math.max(...rawNumericXs) : 1;
    const epochStep =
      isEpochScale && maxEpoch > minEpoch
        ? (maxEpoch - minEpoch) / Math.max(1, points.length - 1)
        : 1;
    const xOf = (point: Point, position: number) => {
      if (!numericAxis) {
        return trendLineModel === 'logarithmic' ? position + 1 : position;
      }
      const x = toNumber(point[axisIndex]);
      if (isEpochScale && trendLineModel === 'logarithmic') {
        return 1 + (x - minEpoch) / epochStep;
      }
      return x;
    };
    const predictions = computeTrendPredictions(
      points.map((point, position): [number, number] => [
        xOf(point, position),
        typeof point[valueIndex] === 'number'
          ? (point[valueIndex] as number)
          : NaN,
      ]),
      trendLineModel,
      trendLineWindow,
    );
    if (!predictions) {
      return;
    }
    const color = (item as { itemStyle?: { color?: unknown } }).itemStyle
      ?.color;
    const source = item as {
      id?: unknown;
      xAxisIndex?: number;
      yAxisIndex?: number;
    };
    const name =
      `${item.name ?? ''} (${trendModelLabel(trendLineModel, trendLineWindow)})`.trim();
    trends.push({
      type: 'line',
      id: `${String(source.id ?? item.name ?? trends.length)}${TREND_SERIES_ID_SUFFIX}`,
      name,
      data: points.map((point, position) => {
        const fitted = predictions[position];
        return isHorizontal
          ? [fitted, point[axisIndex]]
          : [point[axisIndex], fitted];
      }),
      ...(source.xAxisIndex !== undefined && { xAxisIndex: source.xAxisIndex }),
      ...(source.yAxisIndex !== undefined && { yAxisIndex: source.yAxisIndex }),
      silent: true,
      animation: false,
      showSymbol: false,
      symbol: 'none',
      connectNulls: trendLineModel !== 'moving_average',
      z: 5,
      lineStyle: {
        type: 'dashed',
        width: 2,
        ...(typeof color === 'string' && { color }),
      },
      ...(typeof color === 'string' && { itemStyle: { color } }),
      emphasis: { disabled: true },
    } as SeriesOption);
  });
  // trend lines go right after the data series, before any annotation series
  return [
    ...result.slice(0, observationCount),
    ...trends,
    ...result.slice(observationCount),
  ];
}
