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
  addAlpha,
  CategoricalColorNamespace,
  DataRecord,
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type {
  BarSeriesOption,
  CustomSeriesOption,
  LineSeriesOption,
  ScatterSeriesOption,
} from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { OrientationType } from '../Timeseries/types';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  readFiniteNumber,
} from '../utils/categoricalChart';
import { convertInteger } from '../utils/convertInteger';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { computeErrorInterval } from '../utils/statsMath';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_ERROR_BAR_FORM_DATA,
  EchartsErrorBarChartProps,
  ErrorBarTransformedProps,
} from './types';

type EChartsOption = ComposeOption<
  BarSeriesOption | LineSeriesOption | ScatterSeriesOption | CustomSeriesOption
>;

interface ErrorPointItem {
  key: string;
  label: string;
  center: number;
  lower: number;
  upper: number;
  margin: number;
  count: number;
  sd: number;
  color: string;
}

export default function transformProps(
  chartProps: EchartsErrorBarChartProps,
): ErrorBarTransformedProps {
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
    groupby,
    metric,
    lowerMetric,
    upperMetric,
    errorMode,
    chartStyle,
    orientation,
    sortOrder,
    colorScheme,
    capWidth,
    whiskerWidth,
    showConfidenceBand,
    showValueLabels,
    yAxisFormat,
    currencyFormat,
    xAxisLabelRotation,
    yAxisTitle,
    yAxisTitleMargin,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_ERROR_BAR_FORM_DATA,
    ...formData,
  };

  const isHorizontal = orientation === OrientationType.Horizontal;
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const lowerLabel = lowerMetric ? getMetricLabel(lowerMetric) : '';
  const upperLabel = upperMetric ? getMetricLabel(upperMetric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const groupbyCols = ensureIsArray(groupby);
  const groupbyLabels = groupbyCols.map(getColumnLabel);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const grouped = new Map<
    string,
    {
      label: string;
      sampleDatum: DataRecord;
      values: number[];
      lowers: number[];
      uppers: number[];
    }
  >();

  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null) return;
    const catLabel = groupbyLabels.length
      ? extractGroupbyLabel({ datum, groupby: groupbyLabels, coltypeMapping })
      : t('All');
    const lo = lowerLabel ? readFiniteNumber(datum[lowerLabel]) : null;
    const hi = upperLabel ? readFiniteNumber(datum[upperLabel]) : null;
    const ex = grouped.get(catLabel);
    if (ex) {
      ex.values.push(val);
      if (lo !== null) ex.lowers.push(lo);
      if (hi !== null) ex.uppers.push(hi);
    } else {
      grouped.set(catLabel, {
        label: catLabel,
        sampleDatum: datum,
        values: [val],
        lowers: lo !== null ? [lo] : [],
        uppers: hi !== null ? [hi] : [],
      });
    }
  });

  const repRows = Array.from(grouped.values()).map(g => g.sampleDatum);
  const { groupbyColumns, categoryKeys, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(repRows, groupbyCols, coltypeMapping, filterState);

  let items: ErrorPointItem[] = [];
  const effectiveMode = errorMode ?? 'ci95';

  Array.from(grouped.values()).forEach((g, idx) => {
    const key = categoryKeys[idx] ?? g.label;
    const color = colorFn(g.label, formData.sliceId);
    if (effectiveMode === 'explicit') {
      const center =
        g.values.reduce((a, b) => a + b, 0) / Math.max(1, g.values.length);
      const rawLo = g.lowers.length ? Math.min(...g.lowers) : center;
      const rawHi = g.uppers.length ? Math.max(...g.uppers) : center;
      const lower = Math.min(rawLo, center);
      const upper = Math.max(rawHi, center);
      items.push({
        key,
        label: g.label,
        center,
        lower,
        upper,
        margin: Math.max(upper - center, center - lower),
        count: g.values.length,
        sd: 0,
        color,
      });
      return;
    }

    const res = computeErrorInterval(g.values, effectiveMode);
    if (!res) return;
    items.push({
      key,
      label: g.label,
      center: res.center,
      lower: res.lower,
      upper: res.upper,
      margin: res.margin,
      count: res.stats.count,
      sd: res.stats.sd,
      color,
    });
  });

  if (sortOrder === 'desc') {
    items = [...items].sort((a, b) => b.center - a.center);
  } else if (sortOrder === 'asc') {
    items = [...items].sort((a, b) => a.center - b.center);
  }

  let minVal = Infinity;
  let maxVal = -Infinity;
  items.forEach(it => {
    minVal = Math.min(minVal, it.lower, it.center);
    maxVal = Math.max(maxVal, it.upper, it.center);
  });
  if (chartStyle === 'bar' && minVal > 0) {
    minVal = 0;
  }

  const primaryColor = items[0]?.color || theme.colorPrimary || '#1f77b4';
  const intervalLabel =
    effectiveMode === 'explicit'
      ? t('Confidence Interval')
      : effectiveMode === 'sd1'
        ? t('±1 SD Whisker')
        : effectiveMode === 'sd2'
          ? t('±2 SD Whisker')
          : effectiveMode === 'se'
            ? t('±1 SE Whisker')
            : effectiveMode === 'minmax'
              ? t('Min–Max Whisker')
              : t('95% CI Whisker');

  const centerSeriesName = metricLabel || t('Mean / Center');
  const legendSeries = [centerSeriesName, intervalLabel];
  const { legendOption, legendPadding } = buildLegendAndGrid({
    legendData: legendSeries,
    showLegend: Boolean(showLegend),
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendState,
    legendIndex,
    legendSort,
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const series: Array<
    | BarSeriesOption
    | LineSeriesOption
    | ScatterSeriesOption
    | CustomSeriesOption
  > = [];

  if (chartStyle === 'bar') {
    series.push({
      type: 'bar',
      name: centerSeriesName,
      barMaxWidth: 44,
      label: {
        show: Boolean(showValueLabels),
        position: isHorizontal ? 'right' : 'top',
        formatter: (params: CallbackDataParams) => {
          const item = (params.data as { errorItem?: ErrorPointItem })
            ?.errorItem;
          return item ? formatter(item.center) : '';
        },
        color: theme.colorText,
        fontSize: 11,
      },
      data: items.map(it => ({
        name: it.key,
        value: it.center,
        errorItem: it,
        itemStyle: {
          color: addAlpha(it.color, 0.85 * getOpacity(it.key)),
          borderRadius: isHorizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
        },
      })),
    });
  } else if (chartStyle === 'line') {
    if (showConfidenceBand && items.length > 1) {
      series.push({
        type: 'custom',
        name: t('Interval Band'),
        silent: true,
        z: 1,
        renderItem: (_params, api) => {
          if (api.value(0) !== 0) return null;
          const upperPts: number[][] = [];
          const lowerPts: number[][] = [];
          items.forEach((it, idx) => {
            upperPts.push(
              api.coord(isHorizontal ? [it.upper, idx] : [idx, it.upper]),
            );
            lowerPts.unshift(
              api.coord(isHorizontal ? [it.lower, idx] : [idx, it.lower]),
            );
          });
          return {
            type: 'polygon',
            shape: { points: [...upperPts, ...lowerPts] },
            style: { fill: addAlpha(primaryColor, 0.16) },
          };
        },
        data: items.map((it, idx) => [idx, it.lower, it.upper]),
      });
    }
    series.push({
      type: 'line',
      name: centerSeriesName,
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { width: 2.5, color: primaryColor },
      itemStyle: { color: primaryColor },
      label: {
        show: Boolean(showValueLabels),
        position: isHorizontal ? 'right' : 'top',
        formatter: (params: CallbackDataParams) => {
          const item = (params.data as { errorItem?: ErrorPointItem })
            ?.errorItem;
          return item ? formatter(item.center) : '';
        },
        color: theme.colorText,
        fontSize: 11,
      },
      data: items.map(it => ({
        name: it.key,
        value: it.center,
        errorItem: it,
      })),
    });
  } else {
    series.push({
      type: 'scatter',
      name: centerSeriesName,
      symbolSize: 10,
      label: {
        show: Boolean(showValueLabels),
        position: isHorizontal ? 'bottom' : 'right',
        formatter: (params: CallbackDataParams) => {
          const item = (params.data as { errorItem?: ErrorPointItem })
            ?.errorItem;
          return item ? formatter(item.center) : '';
        },
        color: theme.colorText,
        fontSize: 11,
      },
      data: items.map(it => ({
        name: it.key,
        value: it.center,
        errorItem: it,
        itemStyle: {
          color: it.color,
          opacity: getOpacity(it.key),
        },
      })),
    });
  }

  const halfCap = (capWidth ?? 14) / 2;
  const lineW = whiskerWidth ?? 2;

  series.push({
    type: 'custom',
    name: intervalLabel,
    z: 5,
    renderItem: (_params, api) => {
      const idx = api.value(0) as number;
      const it = items[idx];
      if (!it) return null;
      const pLo = api.coord(isHorizontal ? [it.lower, idx] : [idx, it.lower]);
      const pHi = api.coord(isHorizontal ? [it.upper, idx] : [idx, it.upper]);
      const stroke = theme.colorText;
      const opacity = 0.85 * getOpacity(it.key);
      if (isHorizontal) {
        return {
          type: 'group',
          children: [
            {
              type: 'line',
              shape: { x1: pLo[0], y1: pLo[1], x2: pHi[0], y2: pHi[1] },
              style: { stroke, lineWidth: lineW, opacity },
            },
            {
              type: 'line',
              shape: {
                x1: pLo[0],
                y1: pLo[1] - halfCap,
                x2: pLo[0],
                y2: pLo[1] + halfCap,
              },
              style: { stroke, lineWidth: lineW, opacity },
            },
            {
              type: 'line',
              shape: {
                x1: pHi[0],
                y1: pHi[1] - halfCap,
                x2: pHi[0],
                y2: pHi[1] + halfCap,
              },
              style: { stroke, lineWidth: lineW, opacity },
            },
          ],
        };
      }
      return {
        type: 'group',
        children: [
          {
            type: 'line',
            shape: { x1: pLo[0], y1: pLo[1], x2: pHi[0], y2: pHi[1] },
            style: { stroke, lineWidth: lineW, opacity },
          },
          {
            type: 'line',
            shape: {
              x1: pLo[0] - halfCap,
              y1: pLo[1],
              x2: pLo[0] + halfCap,
              y2: pLo[1],
            },
            style: { stroke, lineWidth: lineW, opacity },
          },
          {
            type: 'line',
            shape: {
              x1: pHi[0] - halfCap,
              y1: pHi[1],
              x2: pHi[0] + halfCap,
              y2: pHi[1],
            },
            style: { stroke, lineWidth: lineW, opacity },
          },
        ],
      };
    },
    encode: isHorizontal ? { x: [1, 2], y: 0 } : { x: 0, y: [1, 2] },
    data: items.map((it, idx) => ({
      name: it.key,
      value: [idx, it.lower, it.upper],
      errorItem: it,
    })),
  });

  const catAxis = {
    type: 'category' as const,
    data: items.map(it => it.label),
    axisLabel: {
      rotate: xAxisLabelRotation ?? 0,
      interval: 0,
      hideOverlap: true,
    },
  };

  const valAxis = {
    type: 'value' as const,
    name: yAxisTitle || metricLabel,
    nameLocation: 'middle' as const,
    nameGap: convertInteger(yAxisTitleMargin) + 22,
    min:
      Number.isFinite(minVal) && chartStyle === 'bar' && minVal >= 0
        ? 0
        : undefined,
    scale: chartStyle !== 'bar' || minVal < 0,
    splitLine: { lineStyle: { type: 'dashed' as const } },
    axisLabel: { formatter: (v: number) => formatter(v) },
  };

  const echartOptions: EChartsOption = {
    grid: {
      ...defaultGrid,
      containLabel: true,
      top: theme.sizeUnit * 6 + legendPadding.top,
      bottom: theme.sizeUnit * 6 + legendPadding.bottom,
      left: theme.sizeUnit * 5 + legendPadding.left,
      right: theme.sizeUnit * 5 + legendPadding.right,
    },
    legend: legendOption,
    xAxis: isHorizontal ? valAxis : catAxis,
    yAxis: isHorizontal ? catAxis : valAxis,
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      show: !inContextMenu,
      formatter: (params: CallbackDataParams | CallbackDataParams[]) => {
        const list = Array.isArray(params) ? params : [params];
        const first = list.find(
          p => (p.data as { errorItem?: ErrorPointItem })?.errorItem,
        );
        const item = (first?.data as { errorItem?: ErrorPointItem })?.errorItem;
        if (!item) return '';
        const rowsList: string[][] = [
          [t('Center'), formatter(item.center)],
          [t('Upper Bound'), formatter(item.upper)],
          [t('Lower Bound'), formatter(item.lower)],
          [t('Half-Interval (±)'), `± ${formatter(item.margin)}`],
        ];
        if (effectiveMode !== 'explicit') {
          rowsList.push([t('Samples (n)'), String(item.count)]);
          rowsList.push([t('Std Dev'), formatter(item.sd)]);
        }
        return tooltipHtml(rowsList, item.label);
      },
    },
    series,
  };

  return {
    formData,
    width,
    height,
    echartOptions,
    emitCrossFilters,
    groupby: groupbyColumns,
    labelMap,
    selectedValues,
    setDataMask,
    refs,
    onContextMenu,
    onLegendStateChanged,
    onLegendScroll,
  };
}
