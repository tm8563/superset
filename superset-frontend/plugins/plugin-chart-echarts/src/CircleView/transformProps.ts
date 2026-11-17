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
  CategoricalColorNamespace,
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { CustomSeriesOption, ScatterSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { OrientationType } from '../Timeseries/types';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  deterministicUnitHash,
  readFiniteNumber,
} from '../utils/categoricalChart';
import { convertInteger } from '../utils/convertInteger';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  CircleViewTransformedProps,
  DEFAULT_CIRCLE_VIEW_FORM_DATA,
  EchartsCircleViewChartProps,
} from './types';

type EChartsOption = ComposeOption<ScatterSeriesOption | CustomSeriesOption>;

function computeMedian(vals: number[]): number {
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export default function transformProps(
  chartProps: EchartsCircleViewChartProps,
): CircleViewTransformedProps {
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
    detailColumns,
    metric,
    sizeMetric,
    orientation,
    jitterAmount,
    symbolSize,
    opacity,
    showMeanLine,
    showMedianLine,
    colorBy,
    colorScheme,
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
    ...DEFAULT_CIRCLE_VIEW_FORM_DATA,
    ...formData,
  };

  const isHorizontal = orientation === OrientationType.Horizontal;
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const sizeMetricLabel = sizeMetric ? getMetricLabel(sizeMetric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});

  const laneCols = ensureIsArray(groupby);
  const detailCols = ensureIsArray(detailColumns);
  const laneLabels = laneCols.map(getColumnLabel);
  const detailLabels = detailCols.map(getColumnLabel);
  const allCols = [...laneCols, ...detailCols];

  const { groupbyColumns, categoryKeys, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(data, allCols, coltypeMapping, filterState);

  const lanes: string[] = [];
  const laneIndexMap = new Map<string, number>();

  const rows = data.map((datum, idx) => {
    const lane = laneLabels.length
      ? extractGroupbyLabel({ datum, groupby: laneLabels, coltypeMapping })
      : t('All');
    if (!laneIndexMap.has(lane)) {
      laneIndexMap.set(lane, lanes.length);
      lanes.push(lane);
    }
    const detail = detailLabels.length
      ? extractGroupbyLabel({ datum, groupby: detailLabels, coltypeMapping })
      : '';
    const value = readFiniteNumber(datum[metricLabel]);
    const sizeVal = sizeMetricLabel
      ? readFiniteNumber(datum[sizeMetricLabel])
      : null;
    const key = categoryKeys[idx];
    const hash = deterministicUnitHash(`${lane}::${detail}::${idx}`);
    const jitter = (hash * 2 - 1) * (jitterAmount ?? 0.16);
    return {
      lane,
      laneIdx: laneIndexMap.get(lane)!,
      detail,
      value,
      sizeVal,
      key,
      jitter,
    };
  });

  const validRows = rows.filter(
    (r): r is typeof r & { value: number } => r.value !== null,
  );
  const maxSize = validRows.reduce(
    (m, r) => (r.sizeVal !== null ? Math.max(m, Math.abs(r.sizeVal)) : m),
    0,
  );
  const baseSize = symbolSize ?? 11;
  const resolveSize = (sv: number | null) => {
    if (!sizeMetricLabel || sv === null || maxSize <= 0) {
      return baseSize;
    }
    return Math.round(
      Math.max(6, baseSize * (0.5 + 0.9 * Math.sqrt(Math.abs(sv) / maxSize))),
    );
  };

  const colorScale = CategoricalColorNamespace.getScale(colorScheme as string);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);

  const useDetailGroup = colorBy === 'detail' && detailLabels.length > 0;
  const seriesGroups = new Map<string, typeof validRows>();
  validRows.forEach(row => {
    const groupKey = useDetailGroup ? row.detail || t('Other') : row.lane;
    if (!seriesGroups.has(groupKey)) {
      seriesGroups.set(groupKey, []);
    }
    seriesGroups.get(groupKey)!.push(row);
  });

  const legendNames = Array.from(seriesGroups.keys());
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

  const rowByKey = new Map(validRows.map(r => [r.key, r]));

  const scatterSeries: ScatterSeriesOption[] = legendNames.map(groupName => {
    const color = colorScale(groupName, formData.sliceId);
    const items = seriesGroups.get(groupName) ?? [];
    return {
      name: groupName,
      type: 'scatter',
      itemStyle: { color },
      data: items.map(r => {
        const axisPos = r.laneIdx + r.jitter;
        return {
          name: r.key,
          categoryKey: r.key,
          value: isHorizontal ? [r.value, axisPos] : [axisPos, r.value],
          symbolSize: resolveSize(r.sizeVal),
          itemStyle: {
            color,
            borderColor: theme.colorBgContainer,
            borderWidth: 1.5,
            opacity: getOpacity(r.key) * (opacity ?? 0.78),
          },
        };
      }),
    };
  });

  const laneStats: { idx: number; mean: number; median: number }[] = [];
  if (showMeanLine || showMedianLine) {
    lanes.forEach((_, idx) => {
      const vals = validRows.filter(r => r.laneIdx === idx).map(r => r.value);
      if (vals.length > 0) {
        const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
        laneStats.push({ idx, mean, median: computeMedian(vals) });
      }
    });
  }

  const statSeries: CustomSeriesOption[] = [];
  if ((showMedianLine || showMeanLine) && laneStats.length > 0) {
    const markerData: [number, number, number][] = [];
    laneStats.forEach(st => {
      if (showMedianLine) markerData.push([st.idx, st.median, 0]);
      if (showMeanLine) markerData.push([st.idx, st.mean, 1]);
    });
    statSeries.push({
      name: '__lane_stats',
      type: 'custom',
      silent: true,
      z: 6,
      tooltip: { show: false },
      renderItem: (_params, api) => {
        const idx = api.value(0) as number;
        const val = api.value(1) as number;
        const kind = api.value(2) as number;
        const p1 = api.coord(
          isHorizontal ? [val, idx - 0.34] : [idx - 0.34, val],
        );
        const p2 = api.coord(
          isHorizontal ? [val, idx + 0.34] : [idx + 0.34, val],
        );
        return {
          type: 'line',
          shape: { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] },
          style: {
            stroke: kind === 0 ? theme.colorText : theme.colorTextSecondary,
            lineWidth: kind === 0 ? 2.5 : 2,
            lineDash: kind === 1 ? [4, 3] : undefined,
          },
        };
      },
      data: markerData,
    });
  }

  const laneAxis = {
    type: 'value' as const,
    min: -0.5,
    max: Math.max(0.5, lanes.length - 0.5),
    // Ticks start at `min` (-0.5); step 0.5 hits every integer lane index (0, 1, 2...).
    interval: 0.5,
    axisTick: { show: false },
    axisLine: { lineStyle: { color: theme.colorBorder } },
    splitLine: { show: false },
    axisLabel: {
      rotate: xAxisLabelRotation ?? 0,
      interval: 0,
      formatter: (val: number) =>
        Number.isInteger(val) && lanes[val] !== undefined ? lanes[val] : '',
    },
  };

  const valueAxis = {
    type: 'value' as const,
    name: yAxisTitle || metricLabel,
    nameLocation: 'middle' as const,
    nameGap: convertInteger(yAxisTitleMargin) + 18,
    scale: true,
    splitLine: { lineStyle: { type: 'dashed' as const } },
    axisLabel: {
      formatter: (val: number) => formatter(val),
    },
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
    xAxis: isHorizontal ? valueAxis : laneAxis,
    yAxis: isHorizontal ? laneAxis : valueAxis,
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'item',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams) => {
        const key = (params.data as { categoryKey?: string })?.categoryKey;
        const row = key ? rowByKey.get(key) : undefined;
        if (!row) {
          return '';
        }
        const rowsList: string[][] = [
          [metricLabel || t('Value'), formatter(row.value)],
        ];
        if (sizeMetricLabel && row.sizeVal !== null) {
          rowsList.push([sizeMetricLabel, formatter(row.sizeVal)]);
        }
        const st = laneStats.find(s => s.idx === row.laneIdx);
        if (st) {
          if (showMedianLine)
            rowsList.push([t('Lane Median'), formatter(st.median)]);
          if (showMeanLine) rowsList.push([t('Lane Mean'), formatter(st.mean)]);
        }
        const title = row.detail ? `${row.lane} — ${row.detail}` : row.lane;
        return tooltipHtml(rowsList, title);
      },
    },
    series: [...scatterSeries, ...statSeries],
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
