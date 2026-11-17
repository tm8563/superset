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
  getMetricLabel,
  getNumberFormatter,
  NumberFormats,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption, LineSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  readFiniteNumber,
  rgbaToCss,
} from '../utils/categoricalChart';
import { convertInteger } from '../utils/convertInteger';
import { getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_PARETO_FORM_DATA,
  EchartsParetoChartProps,
  ParetoTransformedProps,
} from './types';

type EChartsOption = ComposeOption<BarSeriesOption | LineSeriesOption>;

export interface ParetoRow {
  category: string;
  categoryKey: string;
  value: number;
  sharePct: number;
  cumPct: number;
}

export function computeParetoRows(
  categories: string[],
  categoryKeys: string[],
  values: (number | null)[],
  sortDesc = true,
): ParetoRow[] {
  const combined = categories.map((category, idx) => ({
    category,
    categoryKey: categoryKeys[idx],
    value: values[idx] ?? 0,
  }));
  combined.sort((a, b) => (sortDesc ? b.value - a.value : a.value - b.value));

  const denominator = combined.reduce(
    (sum, item) => sum + Math.max(0, item.value),
    0,
  );
  let running = 0;

  return combined.map(item => {
    const contrib = Math.max(0, item.value);
    running += contrib;
    const sharePct = denominator > 0 ? (contrib / denominator) * 100 : 0;
    const cumPct = denominator > 0 ? (running / denominator) * 100 : 0;
    return {
      ...item,
      sharePct,
      cumPct,
    };
  });
}

export default function transformProps(
  chartProps: EchartsParetoChartProps,
): ParetoTransformedProps {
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
    colorScheme,
    colorByCategory,
    showThresholdLine,
    thresholdValue,
    thresholdColor,
    showValue,
    showCumulativeLabels,
    yAxisFormat,
    currencyFormat,
    xAxisLabelRotation,
    yAxisTitle,
    y2AxisTitle,
    yAxisTitleMargin,
    sortDesc,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_PARETO_FORM_DATA,
    ...formData,
  };

  const metricLabel = metric ? getMetricLabel(metric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const {
    groupbyColumns,
    categories,
    categoryKeys,
    labelMap,
    selectedValues,
    getOpacity,
  } = buildCategoryKeys(data, groupby, coltypeMapping, filterState);

  const rows = computeParetoRows(
    categories,
    categoryKeys,
    data.map(datum => readFiniteNumber(datum[metricLabel]) ?? 0),
    sortDesc !== false,
  );

  const colorScale = CategoricalColorNamespace.getScale(colorScheme as string);
  const primaryBarColor = colorScale(metricLabel || 'bar', formData.sliceId);
  const cumSeriesName = t('Cumulative %');
  const cumLineColor = colorScale(cumSeriesName, formData.sliceId);
  const finalCumColor =
    cumLineColor === primaryBarColor ? '#d97706' : cumLineColor;

  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const pctFormatter = getNumberFormatter(NumberFormats.PERCENT_1_POINT);
  const parsedThreshold = Number(thresholdValue);
  const hasThreshold =
    Boolean(showThresholdLine) &&
    Number.isFinite(parsedThreshold) &&
    parsedThreshold >= 0 &&
    parsedThreshold <= 100;

  const legendSeries = [metricLabel || t('Value'), cumSeriesName];
  const { legendOption, legendPadding } = buildLegendAndGrid({
    showLegend: Boolean(showLegend),
    legendOrientation: legendOrientation!,
    legendType: legendType!,
    legendMargin,
    showSelectorLegend,
    legendSort,
    legendState,
    legendIndex,
    legendData: legendSeries,
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const barData = rows.map(row => ({
    name: row.categoryKey,
    categoryKey: row.categoryKey,
    value: row.value,
    itemStyle: {
      color: colorByCategory
        ? colorScale(row.category, formData.sliceId)
        : primaryBarColor,
      opacity: getOpacity(row.categoryKey),
      borderRadius: [3, 3, 0, 0],
    },
  }));

  const cumData = rows.map(row => ({
    name: row.categoryKey,
    categoryKey: row.categoryKey,
    value: Number(row.cumPct.toFixed(4)),
    itemStyle: {
      opacity: getOpacity(row.categoryKey),
    },
  }));

  const echartOptions: EChartsOption = {
    grid: {
      ...defaultGrid,
      containLabel: true,
      top: theme.sizeUnit * 6 + legendPadding.top,
      bottom: theme.sizeUnit * 6 + legendPadding.bottom,
      left:
        theme.sizeUnit * 5 +
        legendPadding.left +
        (yAxisTitle ? convertInteger(yAxisTitleMargin) : 0),
      right:
        theme.sizeUnit * 6 +
        legendPadding.right +
        (y2AxisTitle ? convertInteger(yAxisTitleMargin) : 0),
    },
    legend: legendOption,
    xAxis: {
      type: 'category',
      data: rows.map(row => row.category),
      axisLabel: {
        rotate: xAxisLabelRotation ?? 0,
        interval: 0,
        hideOverlap: true,
      },
    },
    yAxis: [
      {
        type: 'value',
        name: yAxisTitle || metricLabel,
        nameLocation: 'middle',
        nameGap: convertInteger(yAxisTitleMargin) + 18,
        axisLabel: {
          formatter: (val: number) => formatter(val),
        },
        splitLine: {
          lineStyle: { type: 'dashed' },
        },
      },
      {
        type: 'value',
        name: y2AxisTitle || cumSeriesName,
        nameLocation: 'middle',
        nameGap: convertInteger(yAxisTitleMargin) + 16,
        min: 0,
        max: 100,
        splitLine: { show: false },
        axisLabel: {
          formatter: (val: number) => `${Math.round(val)}%`,
        },
      },
    ],
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      show: !inContextMenu,
      formatter: (params: CallbackDataParams | CallbackDataParams[]) => {
        const list = ensureIsArray(params);
        if (!list.length) {
          return '';
        }
        const idx =
          typeof list[0].dataIndex === 'number' ? list[0].dataIndex : -1;
        const row = rows[idx];
        if (!row) {
          return '';
        }
        return tooltipHtml(
          [
            [metricLabel || t('Value'), formatter(row.value)],
            [t('Share of Total'), pctFormatter(row.sharePct / 100)],
            [cumSeriesName, pctFormatter(row.cumPct / 100)],
          ],
          row.category,
        );
      },
    },
    series: [
      {
        name: metricLabel || t('Value'),
        type: 'bar',
        yAxisIndex: 0,
        data: barData,
        label: {
          show: Boolean(showValue),
          position: 'top',
          color: theme.colorText,
          formatter: ({ value }) =>
            typeof value === 'number' ? formatter(value) : '',
        },
      },
      {
        name: cumSeriesName,
        type: 'line',
        yAxisIndex: 1,
        smooth: false,
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: {
          width: 2.5,
          color: finalCumColor,
        },
        itemStyle: {
          color: finalCumColor,
        },
        label: {
          show: Boolean(showCumulativeLabels),
          position: 'top',
          color: theme.colorTextSecondary,
          formatter: ({ value }) =>
            typeof value === 'number' ? `${value.toFixed(1)}%` : '',
        },
        data: cumData,
        ...(hasThreshold && {
          markLine: {
            silent: true,
            symbol: 'none',
            animation: false,
            lineStyle: {
              type: 'dashed',
              width: 1.5,
              color: rgbaToCss(thresholdColor, { r: 220, g: 38, b: 38, a: 1 }),
            },
            label: {
              show: true,
              position: 'insideEndTop',
              formatter: () => `${parsedThreshold}%`,
              color: rgbaToCss(thresholdColor, { r: 220, g: 38, b: 38, a: 1 }),
            },
            data: [{ yAxis: parsedThreshold }],
          },
        }),
      },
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
