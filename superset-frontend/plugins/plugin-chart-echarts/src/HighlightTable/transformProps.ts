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
import { t } from '@apache-superset/core/translation';
import {
  BinaryQueryObjectFilterClause,
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
  getNumberFormatter,
  getSequentialSchemeRegistry,
  NumberFormats,
  QueryFormColumn,
} from '@superset-ui/core';
import { interpolateRgb } from 'd3-interpolate';
import { scaleLinear } from 'd3-scale';
import {
  buildCurrencyAwareFormatter,
  getWcagContrastTextColor,
  readFiniteNumber,
  resolveXAxisColumn,
  rgbaToCss,
} from '../utils/categoricalChart';
import { getColtypesMapping } from '../utils/series';
import {
  DEFAULT_HIGHLIGHT_TABLE_FORM_DATA,
  HighlightMatrixCell,
  HighlightMatrixModel,
  HighlightMatrixRow,
  HighlightTableChartProps,
  HighlightTableTransformedProps,
} from './types';

function computeMinMax(vals: (number | null)[]): [number, number] {
  const finite = vals.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (!finite.length) return [0, 1];
  const lo = Math.min(...finite);
  const hi = Math.max(...finite);
  if (lo === hi) return [lo - 1, hi + 1];
  return [lo, hi];
}

function makeColorEvaluator(options: {
  colorScaleType: 'sequential' | 'diverging';
  linearColorScheme?: string;
  lowCss: string;
  midCss: string;
  highCss: string;
  colorMidpoint: 'auto_median' | 'zero' | 'custom';
  customMidpoint?: number | string;
}) {
  const registry = getSequentialSchemeRegistry();
  const scheme = registry.get(options.linearColorScheme) ?? registry.get();
  const seqStops = scheme?.colors ?? ['#eff6ff', '#1d4ed8'];

  return {
    getLegendGradient(): string {
      if (options.colorScaleType === 'diverging') {
        return `linear-gradient(90deg, ${options.lowCss}, ${options.midCss}, ${options.highCss})`;
      }
      return `linear-gradient(90deg, ${seqStops.join(', ')})`;
    },
    evaluate(
      valsForDomain: (number | null)[],
      targetVal: number | null,
    ): string | null {
      if (targetVal === null || !Number.isFinite(targetVal)) {
        return null;
      }
      const [lo, hi] = computeMinMax(valsForDomain);
      if (options.colorScaleType === 'diverging') {
        let mid = (lo + hi) / 2;
        if (options.colorMidpoint === 'zero') {
          mid = 0;
        } else if (options.colorMidpoint === 'custom') {
          const parsed = Number(options.customMidpoint);
          if (Number.isFinite(parsed)) {
            mid = parsed;
          }
        } else {
          const finite = valsForDomain
            .filter((v): v is number => v !== null && Number.isFinite(v))
            .sort((a, b) => a - b);
          if (finite.length > 0) {
            mid = finite[Math.floor(finite.length / 2)];
          }
        }
        const safeLo = Math.min(lo, mid - 1e-6);
        const safeHi = Math.max(hi, mid + 1e-6);
        const scale = scaleLinear<string>()
          .domain([safeLo, mid, safeHi])
          .range([options.lowCss, options.midCss, options.highCss])
          .interpolate(interpolateRgb)
          .clamp(true);
        return scale(targetVal);
      }

      if (scheme) {
        return scheme.createLinearScale([lo, hi])(targetVal);
      }
      return scaleLinear<string>()
        .domain([lo, hi])
        .range(['#eff6ff', '#1d4ed8'])
        .clamp(true)(targetVal);
    },
  };
}

export default function transformProps(
  chartProps: HighlightTableChartProps,
): HighlightTableTransformedProps {
  const {
    width,
    height,
    formData,
    queriesData,
    hooks,
    theme,
    filterState,
    emitCrossFilters,
  } = chartProps;
  const { setDataMask = () => {}, onContextMenu } = hooks;
  const { data = [], colnames = [] } = queriesData[0] ?? {};

  const {
    groupby,
    metrics,
    normalizeAcross,
    colorScaleType,
    linearColorScheme,
    lowColor,
    midColor,
    highColor,
    colorMidpoint,
    customMidpoint,
    showRowTotals,
    showColTotals,
    showGrandTotal,
    showColorLegend,
    cellPadding,
    sortRows,
    sortCols,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_HIGHLIGHT_TABLE_FORM_DATA,
    ...formData,
  };

  const groupbyColumns = ensureIsArray(groupby);
  const groupbyLabels = groupbyColumns.map(getColumnLabel);
  const xAxisColumn = resolveXAxisColumn(formData, chartProps.rawFormData) as
    | QueryFormColumn
    | undefined;
  const xAxisLabel = xAxisColumn ? getColumnLabel(xAxisColumn) : '';
  const metricLabels = ensureIsArray(metrics).map(getMetricLabel);
  const primaryMetric = metricLabels[0] ?? colnames[colnames.length - 1] ?? '';

  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const pctFormatter = getNumberFormatter(NumberFormats.PERCENT_1_POINT);

  const lowCss = rgbaToCss(lowColor, { r: 220, g: 38, b: 38, a: 1 });
  const fallbackMid =
    theme?.colorBgContainer && !String(theme.colorBgContainer).startsWith('#1')
      ? { r: 248, g: 250, b: 252, a: 1 }
      : { r: 31, g: 41, b: 55, a: 1 };
  const midCss = rgbaToCss(midColor, fallbackMid);
  const highCss = rgbaToCss(highColor, { r: 37, g: 99, b: 235, a: 1 });

  const colorEval = makeColorEvaluator({
    colorScaleType: colorScaleType === 'diverging' ? 'diverging' : 'sequential',
    linearColorScheme,
    lowCss,
    midCss,
    highCss,
    colorMidpoint: colorMidpoint ?? 'auto_median',
    customMidpoint,
  });

  // Group records by row tuple
  type RowAccumulator = {
    rowKey: string;
    dimValues: string[];
    rawDimVals: (string | null | undefined)[];
    valuesByCol: Map<string, number | null>;
    rawColVals: Map<string, string | null | undefined>;
  };

  const rowAccMap = new Map<string, RowAccumulator>();
  const colSet = new Set<string>();
  const isPivotMode = Boolean(xAxisLabel);

  if (!isPivotMode) {
    metricLabels.forEach(m => colSet.add(m));
  }

  data.forEach(datum => {
    const rawDimVals = groupbyLabels.map(col =>
      Object.hasOwn(datum, col)
        ? (datum[col] as string | null | undefined)
        : null,
    );
    const dimValues = rawDimVals.map(v =>
      v === null || v === undefined ? t('N/A') : String(v),
    );
    const rowKey = JSON.stringify(rawDimVals);
    if (!rowAccMap.has(rowKey)) {
      rowAccMap.set(rowKey, {
        rowKey,
        dimValues: dimValues.length ? dimValues : [t('Total')],
        rawDimVals,
        valuesByCol: new Map(),
        rawColVals: new Map(),
      });
    }
    const rowAcc = rowAccMap.get(rowKey)!;

    if (isPivotMode) {
      const rawX = Object.hasOwn(datum, xAxisLabel)
        ? (datum[xAxisLabel] as string | null | undefined)
        : null;
      const colKey =
        rawX === null || rawX === undefined ? t('N/A') : String(rawX);
      colSet.add(colKey);
      rowAcc.rawColVals.set(colKey, rawX);
      const val = readFiniteNumber(datum[primaryMetric]);
      const prev = rowAcc.valuesByCol.get(colKey);
      rowAcc.valuesByCol.set(
        colKey,
        val === null ? (prev ?? null) : (prev ?? 0) + val,
      );
    } else {
      metricLabels.forEach(m => {
        const val = readFiniteNumber(datum[m]);
        rowAcc.valuesByCol.set(m, val);
      });
    }
  });

  const colList = Array.from(colSet);
  const colSums = new Map<string, number>();
  colList.forEach(colKey => {
    let sum = 0;
    let any = false;
    rowAccMap.forEach(r => {
      const v = r.valuesByCol.get(colKey);
      if (v !== null && v !== undefined) {
        sum += v;
        any = true;
      }
    });
    colSums.set(colKey, any ? sum : 0);
  });

  const sortedCols = [...colList].sort((a, b) => {
    if (sortCols === 'alpha_desc')
      return b.localeCompare(a, undefined, { numeric: true });
    if (sortCols === 'total_desc')
      return (colSums.get(b) ?? 0) - (colSums.get(a) ?? 0);
    if (sortCols === 'total_asc')
      return (colSums.get(a) ?? 0) - (colSums.get(b) ?? 0);
    return a.localeCompare(b, undefined, { numeric: true });
  });

  const rowList = Array.from(rowAccMap.values());
  const rowTotalsMap = new Map<string, number | null>();
  rowList.forEach(r => {
    let sum = 0;
    let any = false;
    sortedCols.forEach(c => {
      const v = r.valuesByCol.get(c);
      if (v !== null && v !== undefined) {
        sum += v;
        any = true;
      }
    });
    rowTotalsMap.set(r.rowKey, any ? sum : null);
  });

  rowList.sort((a, b) => {
    if (sortRows === 'total_asc') {
      return (
        (rowTotalsMap.get(a.rowKey) ?? 0) - (rowTotalsMap.get(b.rowKey) ?? 0)
      );
    }
    if (sortRows === 'alpha_asc') {
      return a.dimValues
        .join(' / ')
        .localeCompare(b.dimValues.join(' / '), undefined, { numeric: true });
    }
    if (sortRows === 'alpha_desc') {
      return b.dimValues
        .join(' / ')
        .localeCompare(a.dimValues.join(' / '), undefined, { numeric: true });
    }
    return (
      (rowTotalsMap.get(b.rowKey) ?? 0) - (rowTotalsMap.get(a.rowKey) ?? 0)
    );
  });

  const allValues: (number | null)[] = [];
  rowList.forEach(r => {
    sortedCols.forEach(c => {
      allValues.push(r.valuesByCol.get(c) ?? null);
    });
  });

  const colValuesMap = new Map<string, (number | null)[]>();
  sortedCols.forEach(c => {
    colValuesMap.set(
      c,
      rowList.map(r => r.valuesByCol.get(c) ?? null),
    );
  });

  const grandSum = Array.from(rowTotalsMap.values()).reduce<number>(
    (acc, v) => acc + (v ?? 0),
    0,
  );
  const hasAnyNumeric = allValues.some(v => v !== null);
  const grandTotal = hasAnyNumeric ? grandSum : null;

  const filterMap: Record<string, (string | null | undefined)[]> = {};

  const matrixRows: HighlightMatrixRow[] = rowList.map(r => {
    const rowSum = rowTotalsMap.get(r.rowKey) ?? null;
    const rowVals = sortedCols.map(c => r.valuesByCol.get(c) ?? null);
    const rowFilterKey = r.rowKey;
    filterMap[rowFilterKey] = [
      ...r.rawDimVals,
      ...(xAxisColumn ? [undefined] : []),
    ];

    const rowDrillFilters: BinaryQueryObjectFilterClause[] = groupbyColumns.map(
      (col, idx) => ({
        col,
        op: '==' as const,
        val: r.rawDimVals[idx] as string,
        formattedVal: r.dimValues[idx],
      }),
    );

    const cells: HighlightMatrixCell[] = sortedCols.map(c => {
      const val = r.valuesByCol.get(c) ?? null;
      const domainVals =
        normalizeAcross === 'row'
          ? rowVals
          : normalizeAcross === 'column'
            ? (colValuesMap.get(c) ?? allValues)
            : allValues;
      const bg = colorEval.evaluate(domainVals, val);
      const fg = bg ? getWcagContrastTextColor(bg) : null;
      const colSum = colSums.get(c) ?? 0;

      const rawColVal = r.rawColVals.get(c);
      const cellFilterKey = isPivotMode ? `${r.rowKey}::${c}` : r.rowKey;
      filterMap[cellFilterKey] = isPivotMode
        ? [...r.rawDimVals, rawColVal]
        : [...r.rawDimVals];

      const drillFilters: BinaryQueryObjectFilterClause[] = [
        ...rowDrillFilters,
        ...(isPivotMode && xAxisColumn
          ? [
              {
                col: xAxisColumn,
                op: '==' as const,
                val: rawColVal as string,
                formattedVal: c,
              },
            ]
          : []),
      ];

      return {
        rawValue: val,
        formattedValue: val !== null ? formatter(val) : '—',
        bgColor: bg,
        textColor: fg,
        colKey: c,
        colLabel: c,
        metricLabel: isPivotMode ? primaryMetric : c,
        rowSharePct:
          val !== null && rowSum && rowSum !== 0
            ? pctFormatter(val / rowSum)
            : '',
        colSharePct:
          val !== null && colSum !== 0 ? pctFormatter(val / colSum) : '',
        tableSharePct:
          val !== null && grandTotal && grandTotal !== 0
            ? pctFormatter(val / grandTotal)
            : '',
        filterKey: cellFilterKey,
        drillFilters,
      };
    });

    return {
      rowKey: r.rowKey,
      dimValues: r.dimValues,
      cells,
      rowTotal: rowSum,
      formattedRowTotal: rowSum !== null ? formatter(rowSum) : '—',
      drillFilters: rowDrillFilters,
    };
  });

  const [globalMin, globalMax] = computeMinMax(allValues);
  const finiteAll = allValues
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);
  const medianVal =
    finiteAll.length > 0 ? finiteAll[Math.floor(finiteAll.length / 2)] : 0;

  const matrix: HighlightMatrixModel = {
    dimLabels: groupbyLabels.length ? groupbyLabels : [t('Category')],
    colHeaders: sortedCols.map(c => {
      const colSum = colSums.get(c) ?? 0;
      return {
        colKey: c,
        label: c,
        colTotal: hasAnyNumeric ? colSum : null,
        formattedColTotal: hasAnyNumeric ? formatter(colSum) : '—',
      };
    }),
    rows: matrixRows,
    grandTotal,
    formattedGrandTotal: grandTotal !== null ? formatter(grandTotal) : '—',
    showRowTotals: Boolean(showRowTotals),
    showColTotals: Boolean(showColTotals),
    showGrandTotal: Boolean(showGrandTotal),
    showColorLegend: Boolean(showColorLegend),
    legendMinLabel: formatter(globalMin),
    legendMidLabel:
      colorScaleType === 'diverging'
        ? formatter(
            colorMidpoint === 'zero'
              ? 0
              : colorMidpoint === 'custom' &&
                  Number.isFinite(Number(customMidpoint))
                ? Number(customMidpoint)
                : medianVal,
          )
        : undefined,
    legendMaxLabel: formatter(globalMax),
    legendGradientCss: colorEval.getLegendGradient(),
    compact: cellPadding === 'compact',
    metricTitle: isPivotMode ? primaryMetric : t('Measures'),
  };

  return {
    refs: {},
    formData,
    width,
    height,
    echartOptions: {},
    matrix,
    filterState,
    emitCrossFilters,
    setDataMask,
    onContextMenu,
    groupbyColumns,
    xAxisColumn,
    selectedFilterKeys: ensureIsArray(
      filterState?.selectedValues as string[] | undefined,
    ),
    filterMap,
    coltypeMapping: getColtypesMapping(queriesData[0] ?? {}),
  };
}
