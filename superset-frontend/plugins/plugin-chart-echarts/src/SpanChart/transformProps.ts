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
import type { CustomSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { OrientationType } from '../Timeseries/types';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  readFiniteNumber,
} from '../utils/categoricalChart';
import { convertInteger } from '../utils/convertInteger';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_SPAN_CHART_FORM_DATA,
  EchartsSpanChartProps,
  SpanChartTransformedProps,
} from './types';

type EChartsOption = ComposeOption<CustomSeriesOption>;

interface SpanCategoryItem {
  key: string;
  label: string;
  minVal: number;
  maxVal: number;
  midVal: number;
  spread: number;
  count: number;
  color: string;
}

export default function transformProps(
  chartProps: EchartsSpanChartProps,
): SpanChartTransformedProps {
  const {
    width,
    height,
    formData,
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
    startMetric,
    endMetric,
    orientation,
    sortBy,
    colorScheme,
    barThickness,
    showEndCaps,
    showMidpoint,
    showLabels,
    yAxisFormat,
    currencyFormat,
    xAxisLabelRotation,
    yAxisTitle,
    yAxisTitleMargin,
  } = {
    ...DEFAULT_SPAN_CHART_FORM_DATA,
    ...formData,
  };

  const isHorizontal = orientation === OrientationType.Horizontal;
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const startLabel = startMetric ? getMetricLabel(startMetric) : '';
  const endLabel = endMetric ? getMetricLabel(endMetric) : '';
  const explicitMode = Boolean(startLabel && endLabel);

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
      samples: number[];
      starts: number[];
      ends: number[];
    }
  >();

  data.forEach(datum => {
    const catLabel = groupbyLabels.length
      ? extractGroupbyLabel({ datum, groupby: groupbyLabels, coltypeMapping })
      : t('All');
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    const sVal = startLabel ? readFiniteNumber(datum[startLabel]) : null;
    const eVal = endLabel ? readFiniteNumber(datum[endLabel]) : null;
    if (val === null && (!explicitMode || (sVal === null && eVal === null))) {
      return;
    }
    let entry = grouped.get(catLabel);
    if (!entry) {
      entry = {
        label: catLabel,
        sampleDatum: datum,
        samples: [],
        starts: [],
        ends: [],
      };
      grouped.set(catLabel, entry);
    }
    if (val !== null) entry.samples.push(val);
    if (sVal !== null) entry.starts.push(sVal);
    if (eVal !== null) entry.ends.push(eVal);
  });

  const repRows = Array.from(grouped.values()).map(g => g.sampleDatum);
  const { groupbyColumns, categoryKeys, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(repRows, groupbyCols, coltypeMapping, filterState);

  let items: SpanCategoryItem[] = [];
  Array.from(grouped.values()).forEach((g, idx) => {
    const key = categoryKeys[idx] ?? g.label;
    const color = colorFn(g.label, formData.sliceId);
    let minVal = 0;
    let maxVal = 0;
    let midVal = 0;
    if (explicitMode && g.starts.length && g.ends.length) {
      const s = Math.min(...g.starts);
      const e = Math.max(...g.ends);
      minVal = Math.min(s, e);
      maxVal = Math.max(s, e);
      midVal = g.samples.length
        ? g.samples.reduce((a, b) => a + b, 0) / g.samples.length
        : (minVal + maxVal) / 2;
    } else if (g.samples.length) {
      minVal = Math.min(...g.samples);
      maxVal = Math.max(...g.samples);
      midVal = g.samples.reduce((a, b) => a + b, 0) / g.samples.length;
    } else {
      return;
    }

    items.push({
      key,
      label: g.label,
      minVal,
      maxVal,
      midVal,
      spread: maxVal - minVal,
      count: g.samples.length || g.starts.length,
      color,
    });
  });

  if (sortBy === 'spread_desc') {
    items = [...items].sort(
      (a, b) => b.spread - a.spread || b.maxVal - a.maxVal,
    );
  } else if (sortBy === 'max_desc') {
    items = [...items].sort((a, b) => b.maxVal - a.maxVal);
  } else if (sortBy === 'min_asc') {
    items = [...items].sort((a, b) => a.minVal - b.minVal);
  }

  let globalMin = Infinity;
  let globalMax = -Infinity;
  items.forEach(it => {
    globalMin = Math.min(globalMin, it.minVal);
    globalMax = Math.max(globalMax, it.maxVal);
  });

  const thick = barThickness ?? 16;
  const radius = Math.round(thick / 2);

  const customSeries: CustomSeriesOption = {
    type: 'custom',
    name: metricLabel || t('Range'),
    renderItem: (_params, api) => {
      const idx = api.value(0) as number;
      const it = items[idx];
      if (!it) return null;

      const pMin = api.coord(
        isHorizontal ? [it.minVal, idx] : [idx, it.minVal],
      );
      const pMax = api.coord(
        isHorizontal ? [it.maxVal, idx] : [idx, it.maxVal],
      );
      const pMid = api.coord(
        isHorizontal ? [it.midVal, idx] : [idx, it.midVal],
      );
      const opacity = getOpacity(it.key);
      const fill = addAlpha(it.color, 0.72 * opacity);

      const children: any[] = [];
      if (isHorizontal) {
        const leftX = Math.min(pMin[0], pMax[0]);
        const spanW = Math.max(4, Math.abs(pMax[0] - pMin[0]));
        children.push({
          type: 'rect',
          shape: {
            x: leftX,
            y: pMin[1] - thick / 2,
            width: spanW,
            height: thick,
            r: radius,
          },
          style: { fill, stroke: it.color, lineWidth: 1.5, opacity },
        });
        if (showLabels) {
          children.push({
            type: 'text',
            silent: true,
            style: {
              text:
                it.spread > 0
                  ? `${formatter(it.minVal)} – ${formatter(it.maxVal)}`
                  : formatter(it.maxVal),
              x: leftX + spanW + (showEndCaps ? 8 : 6),
              y: pMin[1],
              textAlign: 'left',
              textVerticalAlign: 'middle',
              fill: theme.colorTextSecondary,
              fontSize: 11,
            },
          });
        }
      } else {
        const topY = Math.min(pMin[1], pMax[1]);
        const spanH = Math.max(4, Math.abs(pMax[1] - pMin[1]));
        children.push({
          type: 'rect',
          shape: {
            x: pMin[0] - thick / 2,
            y: topY,
            width: thick,
            height: spanH,
            r: radius,
          },
          style: { fill, stroke: it.color, lineWidth: 1.5, opacity },
        });
        if (showLabels) {
          children.push({
            type: 'text',
            silent: true,
            style: {
              text: formatter(it.maxVal),
              x: pMax[0],
              y: topY - (showEndCaps ? 9 : 6),
              textAlign: 'center',
              textVerticalAlign: 'bottom',
              fill: theme.colorTextSecondary,
              fontSize: 10.5,
            },
          });
        }
      }

      if (showEndCaps) {
        const dotR = Math.max(3.5, Math.min(6, thick * 0.28));
        children.push(
          {
            type: 'circle',
            shape: { cx: pMin[0], cy: pMin[1], r: dotR },
            style: {
              fill: theme.colorBgContainer,
              stroke: it.color,
              lineWidth: 2,
              opacity,
            },
          },
          {
            type: 'circle',
            shape: { cx: pMax[0], cy: pMax[1], r: dotR },
            style: {
              fill: it.color,
              stroke: theme.colorBgContainer,
              lineWidth: 1.5,
              opacity,
            },
          },
        );
      }

      if (showMidpoint && it.spread > 0) {
        children.push({
          type: 'circle',
          shape: { cx: pMid[0], cy: pMid[1], r: 3.5 },
          style: {
            fill: theme.colorText,
            stroke: theme.colorBgContainer,
            lineWidth: 1,
            opacity,
          },
        });
      }

      return { type: 'group', children };
    },
    encode: isHorizontal ? { x: [1, 2], y: 0 } : { x: 0, y: [1, 2] },
    data: items.map((it, idx) => ({
      name: it.key,
      value: [idx, it.minVal, it.maxVal, it.spread],
      spanItem: it,
    })),
  };

  const catAxis = {
    type: 'category' as const,
    inverse: isHorizontal,
    data: items.map(it => it.label),
    axisLabel: {
      rotate: isHorizontal ? 0 : (xAxisLabelRotation ?? 0),
      interval: 0,
      hideOverlap: true,
    },
  };

  const valAxis = {
    type: 'value' as const,
    name: yAxisTitle || endLabel || metricLabel,
    nameLocation: 'middle' as const,
    nameGap: convertInteger(yAxisTitleMargin) + 28,
    min: Number.isFinite(globalMin) && globalMin >= 0 ? 0 : undefined,
    scale: globalMin < 0,
    splitLine: { lineStyle: { type: 'dashed' as const } },
    axisLabel: { formatter: (v: number) => formatter(v) },
  };

  const echartOptions: EChartsOption = {
    legend: { show: false },
    grid: {
      ...defaultGrid,
      containLabel: true,
      top: theme.sizeUnit * 6,
      bottom: theme.sizeUnit * 9,
      left: theme.sizeUnit * 5,
      right: theme.sizeUnit * (isHorizontal && showLabels ? 14 : 6),
    },
    xAxis: isHorizontal ? valAxis : catAxis,
    yAxis: isHorizontal ? catAxis : valAxis,
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'item',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams) => {
        const it = (params.data as { spanItem?: SpanCategoryItem })?.spanItem;
        if (!it) return '';
        return tooltipHtml(
          [
            [t('Max (Upper)'), formatter(it.maxVal)],
            [t('Mid / Mean'), formatter(it.midVal)],
            [t('Min (Lower)'), formatter(it.minVal)],
            [t('Spread (Range)'), formatter(it.spread)],
            [t('Samples'), String(it.count)],
          ],
          it.label,
        );
      },
    },
    series: [customSeries],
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
