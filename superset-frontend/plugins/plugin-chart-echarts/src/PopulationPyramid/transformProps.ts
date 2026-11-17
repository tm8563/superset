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
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
  getNumberFormatter,
  NumberFormats,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { extractSlopePairs } from '../Slope/transformProps';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  rgbaToCss,
} from '../utils/categoricalChart';
import { convertInteger } from '../utils/convertInteger';
import { getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_PYRAMID_FORM_DATA,
  EchartsPopulationPyramidChartProps,
  PopulationPyramidTransformedProps,
} from './types';

type EChartsOption = ComposeOption<BarSeriesOption>;

export default function transformProps(
  chartProps: EchartsPopulationPyramidChartProps,
): PopulationPyramidTransformedProps {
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
    dataMode,
    groupby,
    metric,
    splitColumn,
    leftGroupValue,
    rightGroupValue,
    leftMetric,
    rightMetric,
    leftLabel,
    rightLabel,
    leftColor,
    rightColor,
    displayAsPercentage,
    symmetricBounds,
    invertAxis,
    showValue,
    xAxisFormat,
    currencyFormat,
    xAxisLabel,
    yAxisLabel,
    xAxisTitleMargin,
    yAxisTitleMargin,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_PYRAMID_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const groupbyLabels = (
    Array.isArray(groupby) ? groupby : groupby ? [groupby] : []
  ).map(getColumnLabel);

  const extracted = extractSlopePairs(data, groupbyLabels, coltypeMapping, {
    comparisonMode: dataMode === 'metrics' ? 'metrics' : 'dimension',
    startMetricLabel: leftMetric ? getMetricLabel(leftMetric) : '',
    endMetricLabel: rightMetric ? getMetricLabel(rightMetric) : '',
    metricLabel: metric ? getMetricLabel(metric) : '',
    periodColumnLabel: splitColumn ? getColumnLabel(splitColumn) : '',
    startPeriodValue: leftGroupValue,
    endPeriodValue: rightGroupValue,
  });

  const rows = invertAxis ? [...extracted.rows].reverse() : [...extracted.rows];
  const { groupbyColumns, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(
      extracted.sourceRows,
      groupby,
      coltypeMapping,
      filterState,
    );

  const leftSeriesName = leftLabel?.trim() || extracted.resolvedStartLabel;
  const rightSeriesName = rightLabel?.trim() || extracted.resolvedEndLabel;

  const leftCss = rgbaToCss(leftColor, { r: 37, g: 99, b: 235, a: 1 });
  const rightCss = rgbaToCss(rightColor, { r: 225, g: 29, b: 72, a: 1 });

  const totalPop = rows.reduce(
    (sum, row) =>
      sum + Math.abs(row.startValue ?? 0) + Math.abs(row.endValue ?? 0),
    0,
  );

  const rawFormatter = buildCurrencyAwareFormatter(xAxisFormat, currencyFormat);
  const pctFormatter = getNumberFormatter(NumberFormats.PERCENT_1_POINT);
  const formatDisplay = (absVal: number) =>
    displayAsPercentage && totalPop > 0
      ? pctFormatter(absVal / totalPop)
      : rawFormatter(absVal);

  const toPlotVal = (absVal: number) =>
    displayAsPercentage && totalPop > 0 ? (absVal / totalPop) * 100 : absVal;

  const axisAbsMax = rows.reduce(
    (m, row) =>
      Math.max(
        m,
        toPlotVal(Math.abs(row.startValue ?? 0)),
        toPlotVal(Math.abs(row.endValue ?? 0)),
      ),
    0,
  );
  const paddedMax =
    axisAbsMax > 0 ? Number((axisAbsMax * 1.1).toPrecision(3)) : undefined;

  const { legendOption, legendPadding } = buildLegendAndGrid({
    showLegend: Boolean(showLegend),
    legendOrientation: legendOrientation!,
    legendType: legendType!,
    legendMargin,
    showSelectorLegend,
    legendSort,
    legendState,
    legendIndex,
    legendData: [leftSeriesName, rightSeriesName],
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const rowMap = new Map(rows.map(r => [r.categoryKey, r]));

  const series: BarSeriesOption[] = [
    {
      name: leftSeriesName,
      type: 'bar',
      stack: 'pyramid',
      itemStyle: { color: leftCss, borderRadius: [3, 0, 0, 3] },
      label: {
        show: Boolean(showValue),
        position: 'left',
        color: theme.colorText,
        formatter: params => {
          const item = rows[params.dataIndex];
          return item ? formatDisplay(Math.abs(item.startValue ?? 0)) : '';
        },
      },
      data: rows.map(row => ({
        name: row.categoryKey,
        categoryKey: row.categoryKey,
        value: -toPlotVal(Math.abs(row.startValue ?? 0)),
        itemStyle: { opacity: getOpacity(row.categoryKey) },
      })),
    },
    {
      name: rightSeriesName,
      type: 'bar',
      stack: 'pyramid',
      itemStyle: { color: rightCss, borderRadius: [0, 3, 3, 0] },
      label: {
        show: Boolean(showValue),
        position: 'right',
        color: theme.colorText,
        formatter: params => {
          const item = rows[params.dataIndex];
          return item ? formatDisplay(Math.abs(item.endValue ?? 0)) : '';
        },
      },
      data: rows.map(row => ({
        name: row.categoryKey,
        categoryKey: row.categoryKey,
        value: toPlotVal(Math.abs(row.endValue ?? 0)),
        itemStyle: { opacity: getOpacity(row.categoryKey) },
      })),
    },
  ];

  const echartOptions: EChartsOption = {
    grid: {
      ...defaultGrid,
      containLabel: true,
      top:
        theme.sizeUnit * 6 +
        legendPadding.top +
        convertInteger(xAxisTitleMargin),
      bottom: theme.sizeUnit * 6 + legendPadding.bottom,
      left:
        theme.sizeUnit * 5 +
        legendPadding.left +
        convertInteger(yAxisTitleMargin),
      right: theme.sizeUnit * 5 + legendPadding.right,
    },
    legend: legendOption,
    xAxis: {
      type: 'value',
      name:
        xAxisLabel || (displayAsPercentage ? t('% of Total Population') : ''),
      nameLocation: 'middle',
      nameGap: convertInteger(xAxisTitleMargin) + 16,
      ...(symmetricBounds && paddedMax
        ? { min: -paddedMax, max: paddedMax }
        : {}),
      splitLine: { lineStyle: { type: 'dashed' } },
      axisLabel: {
        formatter: (value: number) =>
          displayAsPercentage
            ? `${Math.abs(value).toFixed(1)}%`
            : rawFormatter(Math.abs(value)),
      },
    },
    yAxis: {
      type: 'category',
      name: yAxisLabel || '',
      nameLocation: 'middle',
      nameGap: convertInteger(yAxisTitleMargin) + 18,
      axisLine: { lineStyle: { color: theme.colorBorder } },
      axisTick: { show: false },
      data: rows.map(r => r.category),
    },
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      show: !inContextMenu,
      formatter: (params: CallbackDataParams | CallbackDataParams[]) => {
        const list = ensureIsArray(params);
        if (!list.length) return '';
        const idx =
          typeof list[0].dataIndex === 'number' ? list[0].dataIndex : -1;
        const row = rows[idx];
        const byKey = (list[0].data as { categoryKey?: string } | undefined)
          ?.categoryKey;
        const resolved = row ?? (byKey ? rowMap.get(byKey) : undefined);
        if (!resolved) return '';
        const lv = Math.abs(resolved.startValue ?? 0);
        const rv = Math.abs(resolved.endValue ?? 0);
        const tipRows: string[][] = [
          [
            leftSeriesName,
            totalPop > 0
              ? `${rawFormatter(lv)} (${pctFormatter(lv / totalPop)})`
              : rawFormatter(lv),
          ],
          [
            rightSeriesName,
            totalPop > 0
              ? `${rawFormatter(rv)} (${pctFormatter(rv / totalPop)})`
              : rawFormatter(rv),
          ],
          [t('Bracket Total'), rawFormatter(lv + rv)],
        ];
        return tooltipHtml(tipRows, resolved.category);
      },
    },
    series,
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
