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
import type { CustomSeriesOption, ScatterSeriesOption } from 'echarts/charts';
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
import {
  computeViolinDistribution,
  SampleStats,
  ViolinDensityPoint,
} from '../utils/statsMath';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_VIOLIN_PLOT_FORM_DATA,
  EchartsViolinPlotChartProps,
  ViolinPlotTransformedProps,
} from './types';

type EChartsOption = ComposeOption<CustomSeriesOption | ScatterSeriesOption>;

interface ViolinCategory {
  key: string;
  label: string;
  idx: number;
  stats: SampleStats;
  curve: ViolinDensityPoint[];
  maxDensity: number;
  whiskerLow: number;
  whiskerHigh: number;
  outliers: number[];
  color: string;
}

export default function transformProps(
  chartProps: EchartsViolinPlotChartProps,
): ViolinPlotTransformedProps {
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
    orientation,
    colorScheme,
    violinWidthPct,
    violinOpacity,
    bandwidthFactor,
    showBoxOverlay,
    showMedianMarker,
    showMeanMarker,
    showOutliers,
    yAxisFormat,
    currencyFormat,
    xAxisLabelRotation,
    yAxisTitle,
    yAxisTitleMargin,
    legendOrientation,
    legendType,
    legendMargin,
    legendSort,
  } = {
    ...DEFAULT_VIOLIN_PLOT_FORM_DATA,
    ...formData,
  };

  const isHorizontal = orientation === OrientationType.Horizontal;
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const groupbyCols = ensureIsArray(groupby);
  const groupbyLabels = groupbyCols.map(getColumnLabel);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const groupedSamples = new Map<
    string,
    { label: string; sampleDatum: DataRecord; values: number[] }
  >();

  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null) return;
    const catLabel = groupbyLabels.length
      ? extractGroupbyLabel({ datum, groupby: groupbyLabels, coltypeMapping })
      : t('All');
    const existing = groupedSamples.get(catLabel);
    if (existing) {
      existing.values.push(val);
    } else {
      groupedSamples.set(catLabel, {
        label: catLabel,
        sampleDatum: datum,
        values: [val],
      });
    }
  });

  const repRows = Array.from(groupedSamples.values()).map(g => g.sampleDatum);
  const {
    groupbyColumns,
    categoryKeys: repKeys,
    labelMap,
    selectedValues,
    getOpacity,
  } = buildCategoryKeys(repRows, groupbyCols, coltypeMapping, filterState);

  const violins: ViolinCategory[] = [];
  let minBound = Infinity;
  let maxBound = -Infinity;

  Array.from(groupedSamples.values()).forEach((group, idx) => {
    const dist = computeViolinDistribution(
      group.values,
      36,
      bandwidthFactor ?? 1.0,
    );
    if (!dist) return;
    const { stats, curve } = dist;
    const iqr = Math.max(0, stats.q3 - stats.q1);
    const fenceLo = stats.q1 - 1.5 * iqr;
    const fenceHi = stats.q3 + 1.5 * iqr;
    const inliers = group.values.filter(v => v >= fenceLo && v <= fenceHi);
    const whiskerLow = inliers.length ? Math.min(...inliers) : stats.min;
    const whiskerHigh = inliers.length ? Math.max(...inliers) : stats.max;
    const outliers = showOutliers
      ? group.values.filter(v => v < fenceLo || v > fenceHi).slice(0, 60)
      : [];
    const maxDensity = curve.reduce((m, pt) => Math.max(m, pt.density), 0);
    curve.forEach(pt => {
      minBound = Math.min(minBound, pt.value);
      maxBound = Math.max(maxBound, pt.value);
    });
    minBound = Math.min(minBound, stats.min);
    maxBound = Math.max(maxBound, stats.max);

    const key = repKeys[idx] ?? group.label;
    violins.push({
      key,
      label: group.label,
      idx: violins.length,
      stats,
      curve,
      maxDensity: maxDensity || 1,
      whiskerLow,
      whiskerHigh,
      outliers,
      color: colorFn(group.label, formData.sliceId),
    });
  });

  const maxHalfRatio = ((violinWidthPct ?? 72) / 100) * 0.45;
  const globalMaxDensity = violins.reduce(
    (m, v) => Math.max(m, v.maxDensity),
    1e-9,
  );

  const outlierPoints: Array<{
    name: string;
    value: [number, number];
    catLabel: string;
    val: number;
    itemStyle: { color: string; opacity: number };
  }> = [];
  violins.forEach(v => {
    v.outliers.forEach(val => {
      outlierPoints.push({
        name: v.key,
        value: isHorizontal ? [val, v.idx] : [v.idx, val],
        catLabel: v.label,
        val,
        itemStyle: {
          color: v.color,
          opacity: 0.75 * getOpacity(v.key),
        },
      });
    });
  });

  const { legendOption, legendPadding } = buildLegendAndGrid({
    legendData: [],
    showLegend: false,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend: false,
    legendState,
    legendIndex,
    legendSort,
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  const seriesData = violins.map(v => ({
    name: v.key,
    value: [v.idx, v.stats.min, v.stats.max, v.stats.median],
    violin: v,
  }));

  const violinSeries: CustomSeriesOption = {
    type: 'custom',
    name: metricLabel || t('Distribution'),
    renderItem: (_params, api) => {
      const idx = api.value(0) as number;
      const v = violins[idx];
      if (!v) return null;

      const unitCenter = api.coord(isHorizontal ? [0, idx] : [idx, 0]);
      const rawStep = api.size!([1, 1]);
      const unitStep = Array.isArray(rawStep) ? rawStep : [rawStep, rawStep];
      const catStepPx = Math.max(16, isHorizontal ? unitStep[1] : unitStep[0]);
      const halfSpanPx = catStepPx * maxHalfRatio;
      const normDensity = v.maxDensity > 0 ? v.maxDensity : globalMaxDensity;
      const opacity = getOpacity(v.key);

      const leftPts: number[][] = [];
      const rightPts: number[][] = [];

      v.curve.forEach(pt => {
        const half = (pt.density / normDensity) * halfSpanPx;
        if (isHorizontal) {
          const xy = api.coord([pt.value, idx]);
          leftPts.push([xy[0], xy[1] - half]);
          rightPts.unshift([xy[0], xy[1] + half]);
        } else {
          const xy = api.coord([idx, pt.value]);
          leftPts.push([xy[0] - half, xy[1]]);
          rightPts.unshift([xy[0] + half, xy[1]]);
        }
      });

      const polyPoints = [...leftPts, ...rightPts];
      const children: any[] = [
        {
          type: 'polygon',
          shape: { points: polyPoints, smooth: 0.25 },
          style: {
            fill: addAlpha(v.color, (violinOpacity ?? 0.45) * opacity),
            stroke: v.color,
            lineWidth: 1.5,
            opacity,
          },
          emphasis: {
            style: {
              fill: addAlpha(
                v.color,
                Math.min(0.85, (violinOpacity ?? 0.45) + 0.2),
              ),
              lineWidth: 2.5,
            },
          },
        },
      ];

      if (showBoxOverlay) {
        const wLo = api.coord(
          isHorizontal ? [v.whiskerLow, idx] : [idx, v.whiskerLow],
        );
        const wHi = api.coord(
          isHorizontal ? [v.whiskerHigh, idx] : [idx, v.whiskerHigh],
        );
        const q1Pt = api.coord(
          isHorizontal ? [v.stats.q1, idx] : [idx, v.stats.q1],
        );
        const q3Pt = api.coord(
          isHorizontal ? [v.stats.q3, idx] : [idx, v.stats.q3],
        );
        const boxHalf = Math.min(7, Math.max(3, halfSpanPx * 0.22));
        children.push({
          type: 'line',
          shape: { x1: wLo[0], y1: wLo[1], x2: wHi[0], y2: wHi[1] },
          style: {
            stroke: theme.colorText,
            lineWidth: 1.5,
            opacity: 0.85 * opacity,
          },
        });
        if (isHorizontal) {
          children.push({
            type: 'rect',
            shape: {
              x: Math.min(q1Pt[0], q3Pt[0]),
              y: unitCenter[1] - boxHalf,
              width: Math.max(2, Math.abs(q3Pt[0] - q1Pt[0])),
              height: boxHalf * 2,
              r: 2,
            },
            style: {
              fill: theme.colorBgContainer,
              stroke: theme.colorText,
              lineWidth: 1.4,
              opacity: 0.9 * opacity,
            },
          });
        } else {
          children.push({
            type: 'rect',
            shape: {
              x: unitCenter[0] - boxHalf,
              y: Math.min(q1Pt[1], q3Pt[1]),
              width: boxHalf * 2,
              height: Math.max(2, Math.abs(q3Pt[1] - q1Pt[1])),
              r: 2,
            },
            style: {
              fill: theme.colorBgContainer,
              stroke: theme.colorText,
              lineWidth: 1.4,
              opacity: 0.9 * opacity,
            },
          });
        }
      }

      if (showMedianMarker) {
        const med = api.coord(
          isHorizontal ? [v.stats.median, idx] : [idx, v.stats.median],
        );
        children.push({
          type: 'circle',
          shape: { cx: med[0], cy: med[1], r: 4 },
          style: {
            fill: theme.colorBgContainer,
            stroke: v.color,
            lineWidth: 2,
            opacity,
          },
        });
      }

      if (showMeanMarker) {
        const mn = api.coord(
          isHorizontal ? [v.stats.mean, idx] : [idx, v.stats.mean],
        );
        const r = 4.5;
        children.push({
          type: 'polygon',
          shape: {
            points: [
              [mn[0], mn[1] - r],
              [mn[0] + r, mn[1]],
              [mn[0], mn[1] + r],
              [mn[0] - r, mn[1]],
            ],
          },
          style: {
            fill: theme.colorWarning || '#f59e0b',
            stroke: theme.colorText,
            lineWidth: 1,
            opacity,
          },
        });
      }

      return { type: 'group', children };
    },
    encode: isHorizontal ? { x: [1, 2], y: 0 } : { x: 0, y: [1, 2] },
    data: seriesData,
  };

  const catAxis = {
    type: 'category' as const,
    data: violins.map(v => v.label),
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
    scale: true,
    splitLine: { lineStyle: { type: 'dashed' as const } },
    axisLabel: { formatter: (val: number) => formatter(val) },
  };

  const allSeries: Array<CustomSeriesOption | ScatterSeriesOption> = [
    violinSeries,
  ];
  if (outlierPoints.length) {
    allSeries.push({
      type: 'scatter',
      name: t('Outliers'),
      symbolSize: 6,
      data: outlierPoints,
    });
  }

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
      trigger: 'item',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams) => {
        const d = params.data as
          | { violin?: ViolinCategory; catLabel?: string; val?: number }
          | undefined;
        if (d?.violin) {
          const st = d.violin.stats;
          const rowsList: string[][] = [
            [t('Samples (n)'), String(st.count)],
            [t('Max'), formatter(st.max)],
            [t('Q3 (75%)'), formatter(st.q3)],
            [t('Median'), formatter(st.median)],
            [t('Mean'), formatter(st.mean)],
            [t('Q1 (25%)'), formatter(st.q1)],
            [t('Min'), formatter(st.min)],
            [t('Std Dev'), formatter(st.sd)],
          ];
          if (st.count === 1) {
            rowsList.push([
              t('Tip'),
              t('Add Sample Breakdown dimension for multi-point KDE'),
            ]);
          }
          return tooltipHtml(rowsList, d.violin.label);
        }
        if (d?.catLabel !== undefined && d?.val !== undefined) {
          return tooltipHtml(
            [[metricLabel || t('Outlier'), formatter(d.val)]],
            `${d.catLabel} (${t('Outlier')})`,
          );
        }
        return '';
      },
    },
    series: allSeries,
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
