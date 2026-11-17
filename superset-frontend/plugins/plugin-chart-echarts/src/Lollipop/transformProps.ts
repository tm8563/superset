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
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption, SeriesOption } from 'echarts';
import type { BarSeriesOption, ScatterSeriesOption } from 'echarts/charts';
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
import {
  parseReferenceConstants,
  withReferenceAnalytics,
} from '../utils/referenceLines';
import { getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_LOLLIPOP_FORM_DATA,
  EchartsLollipopChartProps,
  LollipopTransformedProps,
} from './types';

type EChartsOption = ComposeOption<BarSeriesOption | ScatterSeriesOption>;

export default function transformProps(
  chartProps: EchartsLollipopChartProps,
): LollipopTransformedProps {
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
    sizeMetric,
    orientation,
    sortBy,
    stemWidth,
    headSize,
    colorScheme,
    colorByCategory,
    showValue,
    yAxisFormat,
    currencyFormat,
    xAxisLabelRotation,
    yAxisTitle,
    yAxisTitleMargin,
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
    ...DEFAULT_LOLLIPOP_FORM_DATA,
    ...formData,
  };

  const isHorizontal = orientation !== OrientationType.Vertical;
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const sizeMetricLabel = sizeMetric ? getMetricLabel(sizeMetric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const {
    groupbyColumns,
    categories,
    categoryKeys,
    labelMap,
    selectedValues,
    getOpacity,
  } = buildCategoryKeys(data, groupby, coltypeMapping, filterState);

  const items = categories.map((category, idx) => ({
    category,
    categoryKey: categoryKeys[idx],
    value: readFiniteNumber(data[idx][metricLabel]) ?? 0,
    sizeValue: sizeMetricLabel
      ? readFiniteNumber(data[idx][sizeMetricLabel])
      : null,
  }));

  items.sort((a, b) => {
    if (sortBy === 'value_asc') return a.value - b.value;
    if (sortBy === 'alpha_asc')
      return a.category.localeCompare(b.category, undefined, { numeric: true });
    if (sortBy === 'alpha_desc')
      return b.category.localeCompare(a.category, undefined, { numeric: true });
    return b.value - a.value;
  });

  // In horizontal bar/scatter mode, index 0 renders at the bottom by default unless inverted.
  if (isHorizontal) {
    items.reverse();
  }

  const maxSize = items.reduce(
    (m, item) =>
      item.sizeValue !== null ? Math.max(m, Math.abs(item.sizeValue)) : m,
    0,
  );
  const baseHead = headSize ?? 13;
  const resolveHeadSize = (sizeVal: number | null) => {
    if (!sizeMetricLabel || sizeVal === null || maxSize <= 0) {
      return baseHead;
    }
    const ratio = Math.sqrt(Math.max(0, Math.abs(sizeVal)) / maxSize);
    return Math.round(Math.max(7, baseHead * (0.45 + 0.85 * ratio)));
  };

  const colorScale = CategoricalColorNamespace.getScale(colorScheme as string);
  const singleColor = colorScale(metricLabel || 'lollipop', formData.sliceId);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);

  const axisCats = items.map(item => item.category);
  const { legendOption, legendPadding } = buildLegendAndGrid({
    showLegend: Boolean(showLegend),
    legendOrientation: legendOrientation!,
    legendType: legendType!,
    legendMargin,
    showSelectorLegend,
    legendSort,
    legendState,
    legendIndex,
    legendData: [metricLabel || t('Value')],
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const stemData = items.map(item => ({
    value: item.value,
    name: item.categoryKey,
    itemStyle: {
      color: colorByCategory
        ? colorScale(item.category, formData.sliceId)
        : singleColor,
      opacity: getOpacity(item.categoryKey) * 0.72,
      borderRadius: 2,
    },
  }));

  const headData = items.map(item => {
    const color = colorByCategory
      ? colorScale(item.category, formData.sliceId)
      : singleColor;
    return {
      value: isHorizontal
        ? [item.value, item.category]
        : [item.category, item.value],
      name: item.categoryKey,
      categoryKey: item.categoryKey,
      symbolSize: resolveHeadSize(item.sizeValue),
      itemStyle: {
        color,
        opacity: getOpacity(item.categoryKey),
        borderColor: theme.colorBgContainer,
        borderWidth: 2,
      },
    };
  });

  const headSeries: ScatterSeriesOption = {
    name: metricLabel || t('Value'),
    type: 'scatter',
    z: 4,
    data: headData,
    label: {
      show: Boolean(showValue),
      position: isHorizontal ? 'right' : 'top',
      distance: 6,
      color: theme.colorText,
      formatter: (params: CallbackDataParams) => {
        const pair = params.value as [unknown, unknown] | undefined;
        const raw = isHorizontal ? pair?.[0] : pair?.[1];
        return typeof raw === 'number' ? formatter(raw) : '';
      },
    },
  };

  const analyzedHeadSeries = withReferenceAnalytics(
    [headSeries as SeriesOption],
    {
      statistics: ensureIsArray(referenceLines),
      constants: parseReferenceConstants(referenceLineConstants),
      scope: referenceLineScope === 'series' ? 'series' : 'all',
      showLabels: referenceLineLabels !== false,
      bandType: referenceBand ?? 'none',
      bandBounds: referenceBandBounds,
      showTrendLine: Boolean(showTrendLine),
      trendLineModel: trendLineModel ?? 'linear',
      trendLineWindow: Number(trendLineWindow) || 3,
      isHorizontal,
      observationCount: 1,
      formatValue: value => formatter(value),
      neutralColor: theme.colorTextSecondary,
    },
  );

  const stemSeries: BarSeriesOption = {
    name: `${metricLabel || t('Value')} (stem)`,
    type: 'bar',
    barWidth: stemWidth ?? 2.5,
    silent: true,
    z: 2,
    tooltip: { show: false },
    data: stemData,
  };

  const categoryAxis = {
    type: 'category' as const,
    data: axisCats,
    axisTick: { show: false },
    axisLabel: {
      rotate: xAxisLabelRotation ?? 0,
      interval: 0,
      hideOverlap: true,
    },
  };

  const valueAxis = {
    type: 'value' as const,
    name: yAxisTitle || metricLabel,
    nameLocation: 'middle' as const,
    nameGap: convertInteger(yAxisTitleMargin) + 18,
    splitLine: { lineStyle: { type: 'dashed' as const } },
    axisLabel: {
      formatter: (val: number) => formatter(val),
    },
  };

  const itemByKey = new Map(items.map(it => [it.categoryKey, it]));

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
      data: [metricLabel || t('Value')],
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
        const item = key ? itemByKey.get(key) : undefined;
        if (!item) {
          return '';
        }
        const rows: string[][] = [
          [metricLabel || t('Value'), formatter(item.value)],
        ];
        if (sizeMetricLabel && item.sizeValue !== null) {
          rows.push([sizeMetricLabel, formatter(item.sizeValue)]);
        }
        return tooltipHtml(rows, item.category);
      },
    },
    series: [stemSeries, ...analyzedHeadSeries] as EChartsOption['series'],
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
