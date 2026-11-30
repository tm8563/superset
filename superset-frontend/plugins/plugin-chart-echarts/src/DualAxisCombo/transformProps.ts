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
import { GenericDataType } from '@apache-superset/core/common';
import { t } from '@apache-superset/core/translation';
import {
  CategoricalColorNamespace,
  DataRecord,
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
  getTimeFormatter,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption, SeriesOption } from 'echarts';
import type {
  BarSeriesOption,
  LineSeriesOption,
  ScatterSeriesOption,
} from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  readFiniteNumber,
  resolveXAxisColumn,
} from '../utils/categoricalChart';
import { parseAxisBound } from '../utils/controls';
import {
  parseReferenceConstants,
  withReferenceAnalytics,
} from '../utils/referenceLines';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  ComboSeriesType,
  DEFAULT_DUAL_AXIS_COMBO_FORM_DATA,
  DualAxisComboTransformedProps,
  EchartsDualAxisComboChartProps,
} from './types';

type EChartsOption = ComposeOption<
  BarSeriesOption | LineSeriesOption | ScatterSeriesOption
>;

function mapSeriesConfig(
  kind: ComboSeriesType,
  base: {
    name: string;
    yAxisIndex: number;
    color: string;
    stack?: string;
    showValue: boolean;
    formatter: (v: number) => string;
    textColor: string;
    data: {
      name: string;
      categoryKey: string;
      value: number | null;
      itemStyle: { opacity: number };
    }[];
  },
): SeriesOption {
  const {
    name,
    yAxisIndex,
    color,
    stack,
    showValue,
    formatter,
    textColor,
    data,
  } = base;
  const labelOpt = {
    show: showValue,
    position: stack ? ('inside' as const) : ('top' as const),
    color: textColor,
    formatter: ({ value }: CallbackDataParams) => {
      const rawVal = Array.isArray(value) ? value[1] : value;
      if (rawVal === null || rawVal === undefined || rawVal === '') {
        return '';
      }
      const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
      return Number.isFinite(num) ? formatter(num) : '';
    },
  };

  if (kind === 'bar') {
    return {
      name,
      type: 'bar',
      yAxisIndex,
      ...(stack && { stack }),
      itemStyle: { color, borderRadius: [3, 3, 0, 0] },
      label: labelOpt,
      data,
    } as BarSeriesOption;
  }
  if (kind === 'scatter') {
    return {
      name,
      type: 'scatter',
      yAxisIndex,
      symbolSize: 10,
      itemStyle: { color },
      label: labelOpt,
      data,
    } as ScatterSeriesOption;
  }

  return {
    name,
    type: 'line',
    yAxisIndex,
    ...(stack && { stack }),
    smooth: kind === 'smooth_line',
    step: kind === 'step' ? 'middle' : false,
    ...(kind === 'area' && { areaStyle: { opacity: 0.24 } }),
    symbol: 'circle',
    symbolSize: 7,
    lineStyle: { width: 2.5, color },
    itemStyle: { color },
    label: labelOpt,
    data,
  } as LineSeriesOption;
}

export default function transformProps(
  chartProps: EchartsDualAxisComboChartProps,
): DualAxisComboTransformedProps {
  const {
    width,
    height,
    formData,
    legendState,
    legendIndex,
    queriesData,
    hooks,
    theme,
    inContextMenu,
    filterState,
    emitCrossFilters,
  } = chartProps;
  const refs: Refs = {};
  const { data = [] } = queriesData[0] ?? {};
  const {
    setDataMask = () => {},
    onContextMenu,
    onLegendStateChanged,
    onLegendScroll,
  } = hooks;

  const {
    metrics,
    y2Metrics,
    groupby,
    sortBy,
    y1SeriesType,
    y2SeriesType,
    y1Stack,
    y2Stack,
    y1ShowValue,
    y2ShowValue,
    y1Format,
    y2Format,
    currencyFormat,
    y1Bounds,
    y2Bounds,
    y1AxisTitle,
    y2AxisTitle,
    y1LogAxis,
    y2LogAxis,
    alignYAxesZero,
    colorScheme,
    xAxisLabelRotation,
    zoomable,
    referenceLines,
    referenceLineConstants,
    referenceLineScope,
    referenceLineLabels,
    referenceBand,
    referenceBandBounds,
    showTrendLine,
    trendLineModel,
    trendLineWindow,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_DUAL_AXIS_COMBO_FORM_DATA,
    ...formData,
  };

  const primaryQuery = queriesData[0] ?? {};
  const coltypeMapping = getColtypesMapping(primaryQuery);
  const timeFormatter = getTimeFormatter(formData.dateFormat);
  const xAxisCol = resolveXAxisColumn(formData, chartProps.rawFormData);
  const xAxisLabelCol = xAxisCol ? getColumnLabel(xAxisCol) : '';
  const xIsTemporal = Boolean(
    xAxisLabelCol && coltypeMapping[xAxisLabelCol] === GenericDataType.Temporal,
  );
  const groupbyCols = ensureIsArray(groupby);
  const groupbyLabels = groupbyCols.map(getColumnLabel);
  const filterCols = [...(xAxisCol ? [xAxisCol] : []), ...groupbyCols];

  const {
    categoryKeys: rowCategoryKeys,
    groupbyColumns,
    labelMap,
    selectedValues,
    getOpacity,
  } = buildCategoryKeys(data, filterCols, coltypeMapping, filterState);

  const y1MetricLabels = ensureIsArray(metrics).map(getMetricLabel);
  const y2MetricLabels = ensureIsArray(y2Metrics).map(getMetricLabel);
  const verboseMap = chartProps.datasource?.verboseMap ?? {};
  const defaultY1Title = y1MetricLabels[0]
    ? (verboseMap[y1MetricLabels[0]] ?? y1MetricLabels[0])
    : '';
  const defaultY2Title = y2MetricLabels[0]
    ? (verboseMap[y2MetricLabels[0]] ?? y2MetricLabels[0])
    : '';

  // Deduplicate unique X categories in sorted order
  const xBuckets = new Map<
    string,
    {
      label: string;
      rawX: unknown;
      rows: { datum: DataRecord; groupName: string; rowKey: string }[];
    }
  >();
  data.forEach((datum, idx) => {
    const xLabel = xAxisLabelCol
      ? extractGroupbyLabel({
          datum,
          groupby: [xAxisLabelCol],
          coltypeMapping,
          timeFormatter,
        })
      : t('All');
    const groupName = groupbyLabels.length
      ? extractGroupbyLabel({
          datum,
          groupby: groupbyLabels,
          coltypeMapping,
          timeFormatter,
        })
      : '';
    if (!xBuckets.has(xLabel)) {
      xBuckets.set(xLabel, {
        label: xLabel,
        rawX: xAxisLabelCol ? datum[xAxisLabelCol] : undefined,
        rows: [],
      });
    }
    xBuckets.get(xLabel)!.rows.push({
      datum,
      groupName,
      rowKey: rowCategoryKeys[idx],
    });
  });

  const toEpoch = (v: unknown): number | null => {
    if (v instanceof Date) {
      return Number.isFinite(v.getTime()) ? v.getTime() : null;
    }
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v;
    }
    if (typeof v === 'string' && v.trim()) {
      const parsed = Date.parse(v);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const sortedXCategories = Array.from(xBuckets.keys()).sort((a, b) => {
    const agg = (xKey: string, metricLbl: string) =>
      (xBuckets.get(xKey)?.rows ?? []).reduce(
        (sum, r) => sum + (readFiniteNumber(r.datum[metricLbl]) ?? 0),
        0,
      );
    if (sortBy === 'y1_asc' && y1MetricLabels[0]) {
      return agg(a, y1MetricLabels[0]) - agg(b, y1MetricLabels[0]);
    }
    if (sortBy === 'y2_desc' && y2MetricLabels[0]) {
      return agg(b, y2MetricLabels[0]) - agg(a, y2MetricLabels[0]);
    }
    if (sortBy === 'y2_asc' && y2MetricLabels[0]) {
      return agg(a, y2MetricLabels[0]) - agg(b, y2MetricLabels[0]);
    }
    if (sortBy === 'alpha_asc') {
      if (xIsTemporal) {
        const ta = toEpoch(xBuckets.get(a)?.rawX);
        const tb = toEpoch(xBuckets.get(b)?.rawX);
        if (ta !== null && tb !== null && ta !== tb) {
          return ta - tb;
        }
      }
      return a.localeCompare(b, undefined, { numeric: true });
    }
    if (sortBy === 'alpha_desc') {
      if (xIsTemporal) {
        const ta = toEpoch(xBuckets.get(a)?.rawX);
        const tb = toEpoch(xBuckets.get(b)?.rawX);
        if (ta !== null && tb !== null && ta !== tb) {
          return tb - ta;
        }
      }
      return b.localeCompare(a, undefined, { numeric: true });
    }
    if (y1MetricLabels[0]) {
      return agg(b, y1MetricLabels[0]) - agg(a, y1MetricLabels[0]);
    }
    return 0;
  });

  const uniqueGroups = groupbyLabels.length
    ? Array.from(
        new Set(
          Array.from(xBuckets.values()).flatMap(b =>
            b.rows.map(r => r.groupName),
          ),
        ),
      )
    : [''];

  const y1Formatter = buildCurrencyAwareFormatter(y1Format, currencyFormat);
  const y2Formatter = buildCurrencyAwareFormatter(y2Format, currencyFormat);
  const colorScale = CategoricalColorNamespace.getScale(colorScheme as string);

  const rawSeries: SeriesOption[] = [];
  const axisFormatterBySeries = new Map<string, (v: number) => string>();

  const appendAxisSeries = (
    metricLabels: string[],
    yAxisIndex: 0 | 1,
    seriesType: ComboSeriesType,
    stacked: boolean,
    showValue: boolean,
    fmt: (v: number) => string,
  ) => {
    metricLabels.forEach(metricLbl => {
      uniqueGroups.forEach(groupName => {
        const seriesName = groupName
          ? `${metricLbl} (${groupName})`
          : metricLbl;
        const color = colorScale(seriesName, formData.sliceId);
        axisFormatterBySeries.set(seriesName, fmt);
        const seriesData = sortedXCategories.map(xCat => {
          const match = xBuckets
            .get(xCat)
            ?.rows.find(r => r.groupName === groupName);
          const value = match ? readFiniteNumber(match.datum[metricLbl]) : null;
          const catKey = match?.rowKey ?? '';
          return {
            name: catKey,
            categoryKey: catKey,
            value,
            itemStyle: {
              opacity: catKey ? getOpacity(catKey) : 1,
            },
          };
        });

        rawSeries.push(
          mapSeriesConfig(seriesType, {
            name: seriesName,
            yAxisIndex,
            color,
            stack: stacked ? `stack_${yAxisIndex}` : undefined,
            showValue,
            formatter: fmt,
            textColor: theme.colorText,
            data: seriesData,
          }),
        );
      });
    });
  };

  appendAxisSeries(
    y1MetricLabels,
    0,
    y1SeriesType ?? 'bar',
    Boolean(y1Stack),
    Boolean(y1ShowValue),
    y1Formatter,
  );
  appendAxisSeries(
    y2MetricLabels,
    1,
    y2SeriesType ?? 'line',
    Boolean(y2Stack),
    Boolean(y2ShowValue),
    y2Formatter,
  );

  // Wire reference analytics cleanly onto category/value pairs without mixing Y1 and Y2 scales
  const toPaired = (seriesList: SeriesOption[]) =>
    seriesList.map(s => ({
      ...s,
      data: ((s as { data?: any[] }).data ?? []).map((pt, i) => ({
        ...pt,
        value: [sortedXCategories[i], pt.value],
      })),
    })) as SeriesOption[];

  const y1Paired = toPaired(
    rawSeries.filter(s => (s as { yAxisIndex?: number }).yAxisIndex !== 1),
  );
  const y2Paired = toPaired(
    rawSeries.filter(s => (s as { yAxisIndex?: number }).yAxisIndex === 1),
  );

  const sharedAnalytics = {
    statistics: ensureIsArray(referenceLines),
    constants: parseReferenceConstants(referenceLineConstants),
    scope: (referenceLineScope === 'series' ? 'series' : 'all') as
      | 'all'
      | 'series',
    showLabels: referenceLineLabels !== false,
    bandType: referenceBand ?? 'none',
    bandBounds: referenceBandBounds,
    showTrendLine: Boolean(showTrendLine),
    trendLineModel: trendLineModel ?? 'linear',
    trendLineWindow: Number(trendLineWindow) || 3,
    isHorizontal: false,
    neutralColor: theme.colorTextSecondary,
  };

  const y1Analyzed = y1Paired.length
    ? withReferenceAnalytics(y1Paired, {
        ...sharedAnalytics,
        observationCount: y1Paired.length,
        formatValue: value => y1Formatter(value),
      })
    : [];

  let y2Analyzed: SeriesOption[] = y2Paired;
  if (y2Paired.length) {
    if (y1Paired.length === 0) {
      y2Analyzed = withReferenceAnalytics(y2Paired, {
        ...sharedAnalytics,
        observationCount: y2Paired.length,
        formatValue: value => y2Formatter(value),
      });
    } else if (sharedAnalytics.scope === 'series') {
      y2Analyzed = withReferenceAnalytics(y2Paired, {
        ...sharedAnalytics,
        constants: [],
        bandType:
          sharedAnalytics.bandType === 'custom'
            ? 'none'
            : sharedAnalytics.bandType,
        bandBounds: undefined,
        observationCount: y2Paired.length,
        formatValue: value => y2Formatter(value),
      });
    } else if (sharedAnalytics.showTrendLine) {
      y2Analyzed = withReferenceAnalytics(y2Paired, {
        ...sharedAnalytics,
        statistics: [],
        constants: [],
        bandType: 'none',
        bandBounds: undefined,
        observationCount: y2Paired.length,
        formatValue: value => y2Formatter(value),
      });
    }
  }

  const analyzedSeries = [...y1Analyzed, ...y2Analyzed];

  const legendNames = analyzedSeries
    .map(s => (typeof s.name === 'string' ? s.name : ''))
    .filter(Boolean);

  const { legendOption, legendPadding } = buildLegendAndGrid({
    showLegend: Boolean(showLegend),
    legendOrientation: legendOrientation!,
    legendType: legendType!,
    legendMargin,
    showSelectorLegend,
    legendSort,
    legendState,
    legendIndex,
    legendData: legendNames,
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const [y1Min, y1Max] = y1Bounds ?? [null, null];
  const [y2Min, y2Max] = y2Bounds ?? [null, null];

  const hasY2 = y2MetricLabels.length > 0;
  const resolvedY1Title = y1AxisTitle || defaultY1Title;
  const resolvedY2Title = y2AxisTitle || defaultY2Title;
  const canAlignTicks = Boolean(alignYAxesZero && !y1LogAxis && !y2LogAxis);

  const hasY1Title = Boolean(resolvedY1Title);
  const hasY2Title = hasY2 && Boolean(resolvedY2Title);

  const echartOptions: EChartsOption = {
    grid: {
      ...defaultGrid,
      containLabel: true,
      top: theme.sizeUnit * 6 + legendPadding.top,
      bottom:
        (zoomable ? theme.sizeUnit * 10 : theme.sizeUnit * 6) +
        legendPadding.bottom,
      left:
        (hasY1Title ? theme.sizeUnit * 10 : theme.sizeUnit * 5) +
        legendPadding.left,
      right:
        (hasY2Title ? theme.sizeUnit * 10 : theme.sizeUnit * (hasY2 ? 7 : 4)) +
        legendPadding.right,
    },
    legend: legendOption,
    xAxis: {
      type: 'category',
      data: sortedXCategories,
      axisTick: { show: false },
      axisLabel: {
        rotate: xAxisLabelRotation ?? 0,
        interval: 0,
        hideOverlap: true,
      },
    },
    yAxis: [
      {
        type: y1LogAxis ? 'log' : 'value',
        name: resolvedY1Title,
        nameLocation: 'middle',
        nameGap: 38,
        min: parseAxisBound(y1Min),
        max: parseAxisBound(y1Max),
        alignTicks: canAlignTicks,
        splitLine: { lineStyle: { type: 'dashed' } },
        axisLabel: {
          formatter: (v: number) => y1Formatter(v),
        },
      },
      {
        type: y2LogAxis ? 'log' : 'value',
        show: hasY2,
        name: resolvedY2Title,
        nameLocation: 'middle',
        nameGap: 38,
        min: parseAxisBound(y2Min),
        max: parseAxisBound(y2Max),
        alignTicks: canAlignTicks,
        splitLine: { show: false },
        axisLabel: {
          formatter: (v: number) => y2Formatter(v),
        },
      },
    ],
    ...(zoomable && {
      dataZoom: [
        { type: 'slider', show: true, bottom: legendPadding.bottom + 4 },
        { type: 'inside' },
      ],
    }),
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      show: !inContextMenu,
      formatter: (params: CallbackDataParams | CallbackDataParams[]) => {
        const list = ensureIsArray(params);
        if (!list.length) return '';
        const firstParam = list[0] as CallbackDataParams & {
          axisValueLabel?: string;
        };
        const xTitle =
          firstParam.axisValueLabel || String(firstParam.name ?? '');
        const rows = list
          .map(p => {
            const sName = p.seriesName || '';
            const pair = Array.isArray(p.value) ? p.value[1] : p.value;
            const num =
              pair === null || pair === undefined || pair === ''
                ? NaN
                : typeof pair === 'number'
                  ? pair
                  : Number(pair);
            const targetSeries =
              typeof p.seriesIndex === 'number'
                ? (analyzedSeries[p.seriesIndex] as
                    | { yAxisIndex?: number }
                    | undefined)
                : undefined;
            const fmt =
              axisFormatterBySeries.get(sName) ??
              (targetSeries?.yAxisIndex === 1 ? y2Formatter : y1Formatter);
            return [sName, Number.isFinite(num) ? fmt(num) : '—'];
          })
          .filter(([k]) => Boolean(k));
        return tooltipHtml(rows, xTitle);
      },
    },
    series: analyzedSeries as EChartsOption['series'],
  };

  return {
    refs,
    formData,
    width,
    height,
    echartOptions,
    setDataMask,
    onContextMenu,
    onLegendStateChanged,
    onLegendScroll,
    groupby: groupbyColumns,
    labelMap,
    selectedValues,
    emitCrossFilters,
    coltypeMapping,
  };
}
