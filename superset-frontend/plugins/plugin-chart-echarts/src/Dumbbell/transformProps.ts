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
  getColumnLabel,
  getMetricLabel,
  getNumberFormatter,
  NumberFormats,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { CustomSeriesOption, ScatterSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { extractSlopePairs } from '../Slope/transformProps';
import { OrientationType } from '../Timeseries/types';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  formatSignedDelta,
  rgbaToCss,
} from '../utils/categoricalChart';
import { convertInteger } from '../utils/convertInteger';
import { getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_DUMBBELL_FORM_DATA,
  DumbbellTransformedProps,
  EchartsDumbbellChartProps,
} from './types';

type EChartsOption = ComposeOption<CustomSeriesOption | ScatterSeriesOption>;

export default function transformProps(
  chartProps: EchartsDumbbellChartProps,
): DumbbellTransformedProps {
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
    comparisonMode,
    groupby,
    startMetric,
    endMetric,
    metric,
    periodColumn,
    startPeriodValue,
    endPeriodValue,
    startLabel,
    endLabel,
    orientation,
    sortBy,
    startColor,
    endColor,
    increaseColor,
    decreaseColor,
    colorGapByDirection,
    showDeltaLabel,
    markerSize,
    connectorWidth,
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
    ...DEFAULT_DUMBBELL_FORM_DATA,
    ...formData,
  };

  const isHorizontal = orientation !== OrientationType.Vertical;
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const groupbyLabels = (
    Array.isArray(groupby) ? groupby : groupby ? [groupby] : []
  ).map(getColumnLabel);

  const extracted = extractSlopePairs(data, groupbyLabels, coltypeMapping, {
    comparisonMode: comparisonMode === 'dimension' ? 'dimension' : 'metrics',
    startMetricLabel: startMetric ? getMetricLabel(startMetric) : '',
    endMetricLabel: endMetric ? getMetricLabel(endMetric) : '',
    metricLabel: metric ? getMetricLabel(metric) : '',
    periodColumnLabel: periodColumn ? getColumnLabel(periodColumn) : '',
    startPeriodValue,
    endPeriodValue,
  });

  const { groupbyColumns, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(
      extracted.sourceRows,
      groupby,
      coltypeMapping,
      filterState,
    );

  const pairs = extracted.rows.filter(
    r => r.startValue !== null || r.endValue !== null,
  );
  pairs.sort((a, b) => {
    const gapA = Math.abs((a.endValue ?? 0) - (a.startValue ?? 0));
    const gapB = Math.abs((b.endValue ?? 0) - (b.startValue ?? 0));
    if (sortBy === 'gap_asc') return gapA - gapB;
    if (sortBy === 'end_desc') return (b.endValue ?? 0) - (a.endValue ?? 0);
    if (sortBy === 'start_desc')
      return (b.startValue ?? 0) - (a.startValue ?? 0);
    if (sortBy === 'alpha_asc')
      return a.category.localeCompare(b.category, undefined, { numeric: true });
    return gapB - gapA;
  });
  if (isHorizontal) {
    pairs.reverse();
  }

  const startSeriesName = startLabel?.trim() || extracted.resolvedStartLabel;
  const endSeriesName = endLabel?.trim() || extracted.resolvedEndLabel;

  const startCss = rgbaToCss(startColor, { r: 100, g: 116, b: 139, a: 1 });
  const endCss = rgbaToCss(endColor, { r: 37, g: 99, b: 235, a: 1 });
  const upCss = rgbaToCss(increaseColor, { r: 5, g: 150, b: 105, a: 1 });
  const downCss = rgbaToCss(decreaseColor, { r: 220, g: 38, b: 38, a: 1 });

  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const pctFormatter = getNumberFormatter(NumberFormats.PERCENT_SIGNED_1_POINT);

  const { legendOption, legendPadding } = buildLegendAndGrid({
    showLegend: Boolean(showLegend),
    legendOrientation: legendOrientation!,
    legendType: legendType!,
    legendMargin,
    showSelectorLegend,
    legendSort,
    legendState,
    legendIndex,
    legendData: [startSeriesName, endSeriesName],
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const pairByKey = new Map(pairs.map(p => [p.categoryKey, p]));
  const axisCats = pairs.map(p => p.category);

  const connectorData = pairs
    .map((p, idx) =>
      p.startValue !== null && p.endValue !== null
        ? [idx, p.startValue, p.endValue]
        : null,
    )
    .filter((entry): entry is [number, number, number] => entry !== null);

  const connectorSeries: CustomSeriesOption = {
    name: '__dumbbell_connector',
    type: 'custom',
    silent: true,
    z: 2,
    tooltip: { show: false },
    renderItem: (_params, api) => {
      const idx = api.value(0) as number;
      const startVal = api.value(1) as number;
      const endVal = api.value(2) as number;
      const p1 = api.coord(isHorizontal ? [startVal, idx] : [idx, startVal]);
      const p2 = api.coord(isHorizontal ? [endVal, idx] : [idx, endVal]);
      const pair = pairs[idx];
      const delta = endVal - startVal;
      const stroke = colorGapByDirection
        ? delta > 0
          ? upCss
          : delta < 0
            ? downCss
            : startCss
        : theme.colorTextTertiary;
      const opacity = pair ? getOpacity(pair.categoryKey) * 0.85 : 0.85;
      const children: any[] = [
        {
          type: 'line',
          shape: {
            x1: p1[0],
            y1: p1[1],
            x2: p2[0],
            y2: p2[1],
          },
          style: {
            stroke,
            lineWidth: connectorWidth ?? 4,
            lineCap: 'round',
            opacity,
          },
        },
      ];
      if (showDeltaLabel) {
        children.push({
          type: 'text',
          style: {
            x: (p1[0] + p2[0]) / 2 + (isHorizontal ? 0 : 12),
            y: (p1[1] + p2[1]) / 2 - (isHorizontal ? 10 : 0),
            text: formatSignedDelta(delta, formatter),
            fill: colorGapByDirection ? stroke : theme.colorTextSecondary,
            fontSize: 11,
            fontWeight: 600,
            textAlign: isHorizontal ? 'center' : 'left',
            textVerticalAlign: isHorizontal ? 'bottom' : 'middle',
            opacity,
          },
        });
      }
      return {
        type: 'group',
        children,
      };
    },
    data: connectorData,
  };

  const makeScatter = (
    name: string,
    color: string,
    pick: (p: (typeof pairs)[number]) => number | null,
  ): ScatterSeriesOption => ({
    name,
    type: 'scatter',
    z: 4,
    symbolSize: markerSize ?? 12,
    itemStyle: { color },
    data: pairs
      .map((pair, idx) => {
        const val = pick(pair);
        if (val === null) return null;
        return {
          name: pair.categoryKey,
          categoryKey: pair.categoryKey,
          value: isHorizontal ? [val, idx] : [idx, val],
          itemStyle: {
            color,
            borderColor: theme.colorBgContainer,
            borderWidth: 2,
            opacity: getOpacity(pair.categoryKey),
          },
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null),
  });

  const categoryAxis = {
    type: 'category' as const,
    data: axisCats,
    axisTick: { show: false },
    axisLabel: {
      rotate: xAxisLabelRotation ?? 0,
      interval: 0,
      hideOverlap: true,
    },
    splitLine: {
      show: true,
      lineStyle: { color: theme.colorBorderSecondary, type: 'dotted' as const },
    },
  };

  const valueAxis = {
    type: 'value' as const,
    name: yAxisTitle || '',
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
      right: theme.sizeUnit * 6 + legendPadding.right,
    },
    legend: {
      ...legendOption,
      data: [startSeriesName, endSeriesName],
    },
    xAxis: isHorizontal ? valueAxis : categoryAxis,
    yAxis: isHorizontal ? categoryAxis : valueAxis,
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'item',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams) => {
        const key = (params.data as { categoryKey?: string })?.categoryKey;
        const pair = key ? pairByKey.get(key) : undefined;
        if (!pair) {
          return '';
        }
        const rows: string[][] = [
          [
            startSeriesName,
            pair.startValue !== null ? formatter(pair.startValue) : '—',
          ],
          [
            endSeriesName,
            pair.endValue !== null ? formatter(pair.endValue) : '—',
          ],
        ];
        if (pair.startValue !== null && pair.endValue !== null) {
          const diff = pair.endValue - pair.startValue;
          rows.push([t('Gap'), formatSignedDelta(diff, formatter)]);
          if (pair.startValue !== 0) {
            rows.push([
              t('% Change'),
              pctFormatter(diff / Math.abs(pair.startValue)),
            ]);
          }
        }
        return tooltipHtml(rows, pair.category);
      },
    },
    series: [
      connectorSeries,
      makeScatter(startSeriesName, startCss, p => p.startValue),
      makeScatter(endSeriesName, endCss, p => p.endValue),
    ],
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
