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
  DataRecord,
  getColumnLabel,
  getMetricLabel,
  getNumberFormatter,
  NumberFormats,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { LineSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  formatSignedDelta,
  readFiniteNumber,
  rgbaToCss,
} from '../utils/categoricalChart';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_SLOPE_FORM_DATA,
  EchartsSlopeChartProps,
  SlopeTransformedProps,
} from './types';

type EChartsOption = ComposeOption<LineSeriesOption>;

export interface SlopePair {
  category: string;
  categoryKey: string;
  startValue: number | null;
  endValue: number | null;
}

export interface SlopeExtractionResult {
  rows: SlopePair[];
  sourceRows: DataRecord[];
  resolvedStartLabel: string;
  resolvedEndLabel: string;
}

export function extractSlopePairs(
  data: DataRecord[],
  groupbyLabels: string[],
  coltypeMapping: Record<string, number>,
  options: {
    comparisonMode: 'metrics' | 'dimension';
    startMetricLabel: string;
    endMetricLabel: string;
    metricLabel: string;
    periodColumnLabel: string;
    startPeriodValue?: string;
    endPeriodValue?: string;
  },
): SlopeExtractionResult {
  if (options.comparisonMode === 'dimension' && options.periodColumnLabel) {
    const periods: string[] = [];
    const seenPeriods = new Set<string>();
    data.forEach(datum => {
      const p = datum[options.periodColumnLabel];
      if (p !== null && p !== undefined) {
        const s = String(p);
        if (!seenPeriods.has(s)) {
          seenPeriods.add(s);
          periods.push(s);
        }
      }
    });
    periods.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const resolvedStart =
      options.startPeriodValue?.trim() || periods[0] || t('Start');
    const resolvedEnd =
      options.endPeriodValue?.trim() || periods[periods.length - 1] || t('End');

    const grouped = new Map<
      string,
      {
        datum: DataRecord;
        category: string;
        startValue: number | null;
        endValue: number | null;
      }
    >();

    data.forEach(datum => {
      const category = extractGroupbyLabel({
        datum,
        groupby: groupbyLabels,
        coltypeMapping,
      });
      const tupleKey = `${category}__${JSON.stringify(
        groupbyLabels.map(col =>
          Object.hasOwn(datum, col) ? datum[col] : undefined,
        ),
      )}`;
      if (!grouped.has(tupleKey)) {
        grouped.set(tupleKey, {
          datum,
          category,
          startValue: null,
          endValue: null,
        });
      }
      const entry = grouped.get(tupleKey)!;
      const p = String(datum[options.periodColumnLabel] ?? '');
      const val = readFiniteNumber(datum[options.metricLabel]);
      if (p === resolvedStart) {
        entry.startValue = val;
      } else if (p === resolvedEnd) {
        entry.endValue = val;
      }
    });

    const sourceRows: DataRecord[] = [];
    const rows: SlopePair[] = [];
    grouped.forEach((entry, key) => {
      sourceRows.push(entry.datum);
      rows.push({
        category: entry.category,
        categoryKey: key,
        startValue: entry.startValue,
        endValue: entry.endValue,
      });
    });

    return {
      rows,
      sourceRows,
      resolvedStartLabel: resolvedStart,
      resolvedEndLabel: resolvedEnd,
    };
  }

  const keyInfo = buildCategoryKeys(data, groupbyLabels, coltypeMapping);
  const rows: SlopePair[] = data.map((datum, i) => ({
    category: keyInfo.categories[i],
    categoryKey: keyInfo.categoryKeys[i],
    startValue: readFiniteNumber(datum[options.startMetricLabel]),
    endValue: readFiniteNumber(datum[options.endMetricLabel]),
  }));
  return {
    rows,
    sourceRows: data,
    resolvedStartLabel: options.startMetricLabel || t('Start'),
    resolvedEndLabel: options.endMetricLabel || t('End'),
  };
}

export default function transformProps(
  chartProps: EchartsSlopeChartProps,
): SlopeTransformedProps {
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
    slopeColorMode,
    colorScheme,
    increaseColor,
    decreaseColor,
    flatColor,
    showValue,
    showDelta,
    deltaMode,
    lineWidth,
    markerSize,
    yAxisFormat,
    currencyFormat,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_SLOPE_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const groupbyLabels = (
    Array.isArray(groupby) ? groupby : groupby ? [groupby] : []
  ).map(getColumnLabel);
  const startMetricLabel = startMetric ? getMetricLabel(startMetric) : '';
  const endMetricLabel = endMetric ? getMetricLabel(endMetric) : '';
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const periodColumnLabel = periodColumn ? getColumnLabel(periodColumn) : '';

  const extracted = extractSlopePairs(data, groupbyLabels, coltypeMapping, {
    comparisonMode: comparisonMode === 'dimension' ? 'dimension' : 'metrics',
    startMetricLabel,
    endMetricLabel,
    metricLabel,
    periodColumnLabel,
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

  const leftAxisName = startLabel?.trim() || extracted.resolvedStartLabel;
  const rightAxisName = endLabel?.trim() || extracted.resolvedEndLabel;

  const colorScale = CategoricalColorNamespace.getScale(colorScheme as string);
  const upCss = rgbaToCss(increaseColor, { r: 5, g: 150, b: 105, a: 1 });
  const downCss = rgbaToCss(decreaseColor, { r: 220, g: 38, b: 38, a: 1 });
  const flatCss = rgbaToCss(flatColor, { r: 100, g: 116, b: 139, a: 1 });

  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const pctFormatter = getNumberFormatter(NumberFormats.PERCENT_SIGNED_1_POINT);

  const legendNames = extracted.rows.map(r => r.category);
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

  const formatDeltaSuffix = (
    startVal: number | null,
    endVal: number | null,
  ) => {
    if (!showDelta || startVal === null || endVal === null) {
      return '';
    }
    const diff = endVal - startVal;
    const pct = startVal !== 0 ? pctFormatter(diff / Math.abs(startVal)) : '';
    if (deltaMode === 'percent') {
      return pct ? ` (${pct})` : '';
    }
    if (deltaMode === 'absolute') {
      return ` (${formatSignedDelta(diff, formatter)})`;
    }
    return pct
      ? ` (${formatSignedDelta(diff, formatter)} | ${pct})`
      : ` (${formatSignedDelta(diff, formatter)})`;
  };

  const rowMap = new Map(extracted.rows.map(r => [r.category, r]));

  const series: LineSeriesOption[] = extracted.rows.map(row => {
    const startVal = row.startValue;
    const endVal = row.endValue;
    let color = colorScale(row.category, formData.sliceId);
    if (slopeColorMode !== 'category' && startVal !== null && endVal !== null) {
      if (endVal > startVal) {
        color = upCss;
      } else if (endVal < startVal) {
        color = downCss;
      } else {
        color = flatCss;
      }
    }
    const opacity = getOpacity(row.categoryKey);
    const leftText =
      startVal !== null
        ? `${row.category}: ${formatter(startVal)}`
        : row.category;
    const rightText =
      endVal !== null
        ? `${formatter(endVal)}${formatDeltaSuffix(startVal, endVal)}`
        : '';

    return {
      name: row.category,
      type: 'line',
      smooth: false,
      symbol: 'circle',
      symbolSize: markerSize ?? 8,
      lineStyle: {
        width: lineWidth ?? 2.5,
        color,
        opacity,
      },
      itemStyle: {
        color,
        opacity,
      },
      emphasis: {
        focus: 'series',
        lineStyle: {
          width: (lineWidth ?? 2.5) + 1.5,
        },
      },
      data: [
        {
          value: startVal,
          name: row.categoryKey,
          categoryKey: row.categoryKey,
          label: {
            show: Boolean(showValue),
            position: 'left',
            distance: 8,
            color: theme.colorText,
            formatter: () => leftText,
          },
        },
        {
          value: endVal,
          name: row.categoryKey,
          categoryKey: row.categoryKey,
          label: {
            show: Boolean(showValue),
            position: 'right',
            distance: 8,
            color: slopeColorMode === 'direction' ? color : theme.colorText,
            fontWeight: 600,
            formatter: () => rightText,
          },
        },
      ],
    };
  });

  const labelPad = showValue ? Math.min(180, Math.round(width * 0.24)) : 48;

  const echartOptions: EChartsOption = {
    grid: {
      top: theme.sizeUnit * 7 + legendPadding.top,
      bottom: theme.sizeUnit * 7 + legendPadding.bottom,
      left: labelPad + legendPadding.left,
      right: labelPad + legendPadding.right,
    },
    legend: legendOption,
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: [leftAxisName, rightAxisName],
      axisLine: {
        lineStyle: { color: theme.colorBorder },
      },
      axisTick: { show: false },
      axisLabel: {
        fontWeight: 600,
        color: theme.colorText,
        margin: 14,
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: theme.colorBorderSecondary,
          width: 1.5,
        },
      },
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: { show: false },
      splitLine: { show: false },
      axisLine: { show: false },
    },
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'item',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams) => {
        const pair = params.seriesName
          ? rowMap.get(params.seriesName)
          : undefined;
        if (!pair) {
          return '';
        }
        const rows: string[][] = [
          [
            leftAxisName,
            pair.startValue !== null ? formatter(pair.startValue) : '—',
          ],
          [
            rightAxisName,
            pair.endValue !== null ? formatter(pair.endValue) : '—',
          ],
        ];
        if (pair.startValue !== null && pair.endValue !== null) {
          const diff = pair.endValue - pair.startValue;
          rows.push([t('Change'), formatSignedDelta(diff, formatter)]);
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
