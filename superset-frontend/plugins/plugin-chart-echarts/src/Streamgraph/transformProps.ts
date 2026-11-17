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
  getTimeFormatter,
  tooltipHtml,
} from '@superset-ui/core';
import { GenericDataType } from '@apache-superset/core/common';
import type { ComposeOption } from 'echarts/core';
import type { CustomSeriesOption } from 'echarts/charts';
import type { CallbackDataParams } from 'echarts/types/src/util/types';
import { defaultGrid } from '../defaults';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  buildLegendAndGrid,
  getWcagContrastTextColor,
  readFiniteNumber,
  resolveXAxisColumn,
} from '../utils/categoricalChart';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { computeStreamBaseline } from '../utils/statsMath';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_STREAMGRAPH_FORM_DATA,
  EchartsStreamgraphChartProps,
  StreamgraphTransformedProps,
} from './types';

type EChartsOption = ComposeOption<CustomSeriesOption>;

interface StreamLayerMeta {
  key: string;
  label: string;
  total: number;
  color: string;
  values: number[];
  sampleDatum: DataRecord;
}

/**
 * Evaluates smooth Catmull-Rom points strictly between index `segIdx` and `segIdx + 1`.
 */
function sampleSplineSegment(
  pts: number[][],
  segIdx: number,
  tension: number,
): number[][] {
  if (pts.length <= 1) return pts;
  const p1 = pts[segIdx];
  const p2 = pts[segIdx + 1];
  if (!p2) return [p1];
  if (pts.length <= 2 || tension <= 0.02) {
    return [p1, p2];
  }
  const sub = 6;
  const out: number[][] = [];
  const tScale = Math.min(1, Math.max(0, tension));
  const p0 = pts[Math.max(0, segIdx - 1)];
  const p3 = pts[Math.min(pts.length - 1, segIdx + 2)];
  for (let s = 0; s <= sub; s += 1) {
    const u = s / sub;
    const u2 = u * u;
    const u3 = u2 * u;
    const syCat =
      0.5 *
      (2 * p1[1] +
        (-p0[1] + p2[1]) * u +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
    const sx = p1[0] + (p2[0] - p1[0]) * u;
    const syLin = p1[1] + (p2[1] - p1[1]) * u;
    out.push([sx, syLin * (1 - tScale) + syCat * tScale]);
  }
  return out;
}

export default function transformProps(
  chartProps: EchartsStreamgraphChartProps,
): StreamgraphTransformedProps {
  const {
    width,
    height,
    formData,
    rawFormData,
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
    baselineMode,
    seriesOrder,
    topN,
    smoothness,
    fillOpacity,
    showSeriesLabels,
    xAxisTimeFormat,
    xAxisLabelRotation,
    yAxisFormat,
    currencyFormat,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_STREAMGRAPH_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const xAxisCol = resolveXAxisColumn(formData, rawFormData);
  const rawGroupbyCols = ensureIsArray(groupby);
  const effectiveXCol = xAxisCol ?? rawGroupbyCols[0];
  const seriesGroupCols = xAxisCol ? rawGroupbyCols : rawGroupbyCols.slice(1);
  const xColLabel = effectiveXCol ? getColumnLabel(effectiveXCol) : '';
  const seriesGroupLabels = seriesGroupCols.map(getColumnLabel);
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const timeFormatter = getTimeFormatter(xAxisTimeFormat);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const formatXValue = (datum: Record<string, unknown>): string => {
    if (!xColLabel) return t('All');
    const raw = datum[xColLabel];
    if (raw === null || raw === undefined) return 'NULL';
    if (
      coltypeMapping[xColLabel] === GenericDataType.Temporal ||
      (typeof raw === 'number' && raw > 1e11)
    ) {
      return timeFormatter.format(new Date(raw as string | number));
    }
    return String(raw);
  };

  const xLabels: string[] = [];
  const xIndexMap = new Map<string, number>();
  const layerMap = new Map<
    string,
    { label: string; sampleDatum: DataRecord; byX: Map<string, number> }
  >();

  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null) return;
    const xLabel = formatXValue(datum as Record<string, unknown>);
    if (!xIndexMap.has(xLabel)) {
      xIndexMap.set(xLabel, xLabels.length);
      xLabels.push(xLabel);
    }
    const sLabel = seriesGroupLabels.length
      ? extractGroupbyLabel({
          datum,
          groupby: seriesGroupLabels,
          coltypeMapping,
        })
      : metricLabel || t('Series');
    let layer = layerMap.get(sLabel);
    if (!layer) {
      layer = {
        label: sLabel,
        sampleDatum: datum,
        byX: new Map<string, number>(),
      };
      layerMap.set(sLabel, layer);
    }
    layer.byX.set(xLabel, (layer.byX.get(xLabel) ?? 0) + Math.max(0, val));
  });

  const repRows = Array.from(layerMap.values()).map(l => l.sampleDatum);
  const { groupbyColumns, categoryKeys, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(repRows, seriesGroupCols, coltypeMapping, filterState);

  let layers: StreamLayerMeta[] = Array.from(layerMap.values()).map(
    (layer, idx) => {
      const values = xLabels.map(xl => layer.byX.get(xl) ?? 0);
      const total = values.reduce((a, b) => a + b, 0);
      return {
        key: categoryKeys[idx] ?? layer.label,
        label: layer.label,
        total,
        color: colorFn(layer.label, formData.sliceId),
        values,
        sampleDatum: layer.sampleDatum,
      };
    },
  );

  const maxLayers = Math.max(1, topN ?? 10);
  if (layers.length > maxLayers) {
    layers = [...layers].sort((a, b) => b.total - a.total).slice(0, maxLayers);
  }

  if (seriesOrder === 'total_desc') {
    layers = [...layers].sort((a, b) => b.total - a.total);
  } else if (seriesOrder === 'inside_out') {
    const desc = [...layers].sort((a, b) => b.total - a.total);
    const reordered: StreamLayerMeta[] = [];
    desc.forEach((item, i) => {
      if (i % 2 === 0) {
        reordered.push(item);
      } else {
        reordered.unshift(item);
      }
    });
    layers = reordered;
  }

  const activeIndices: number[] = [];
  layers.forEach((layer, idx) => {
    if (!legendState || legendState[layer.label] !== false) {
      activeIndices.push(idx);
    }
  });

  const activeMatrix = activeIndices.map(i => layers[i].values);
  const { lower: activeLower, upper: activeUpper } = computeStreamBaseline(
    activeMatrix,
    baselineMode ?? 'wiggle',
  );

  const lowerByLayer = layers.map(() =>
    Array.from<number>({ length: xLabels.length }).fill(0),
  );
  const upperByLayer = layers.map(() =>
    Array.from<number>({ length: xLabels.length }).fill(0),
  );
  let yMin = 0;
  let yMax = 0;

  activeIndices.forEach((layerIdx, activePos) => {
    lowerByLayer[layerIdx] = activeLower[activePos] ?? lowerByLayer[layerIdx];
    upperByLayer[layerIdx] = activeUpper[activePos] ?? upperByLayer[layerIdx];
    for (let xi = 0; xi < xLabels.length; xi += 1) {
      yMin = Math.min(yMin, lowerByLayer[layerIdx][xi] ?? 0);
      yMax = Math.max(yMax, upperByLayer[layerIdx][xi] ?? 0);
    }
  });

  const { legendOption, legendPadding } = buildLegendAndGrid({
    legendData: layers.map(l => l.label),
    showLegend: Boolean(showLegend && layers.length > 1),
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

  const tension = smoothness ?? 0.65;
  const opacityBase = fillOpacity ?? 0.88;

  const series: CustomSeriesOption[] = layers.map((layer, layerIdx) => {
    const isActive = !legendState || legendState[layer.label] !== false;
    const loArr = lowerByLayer[layerIdx];
    const hiArr = upperByLayer[layerIdx];

    let widestIdx = 0;
    let widestThick = -1;
    loArr.forEach((lo, xi) => {
      const th = (hiArr[xi] ?? 0) - lo;
      if (th > widestThick) {
        widestThick = th;
        widestIdx = xi;
      }
    });

    return {
      type: 'custom',
      name: layer.label,
      renderItem: (params, api) => {
        if (!isActive || !xLabels.length) {
          return null;
        }
        const di = params.dataIndex;
        const upperCoords: number[][] = [];
        const lowerCoords: number[][] = [];
        for (let xi = 0; xi < xLabels.length; xi += 1) {
          upperCoords.push(api.coord([xi, hiArr[xi] ?? 0]));
          lowerCoords.push(api.coord([xi, loArr[xi] ?? 0]));
        }

        const opacity = opacityBase * getOpacity(layer.key);
        const fillCol = addAlpha(layer.color, opacity);
        const children: any[] = [];

        if (xLabels.length === 1) {
          if (di !== 0) return null;
          children.push({
            type: 'polygon',
            shape: {
              points: [
                [upperCoords[0][0] - 18, upperCoords[0][1]],
                [upperCoords[0][0] + 18, upperCoords[0][1]],
                [lowerCoords[0][0] + 18, lowerCoords[0][1]],
                [lowerCoords[0][0] - 18, lowerCoords[0][1]],
              ],
            },
            style: { fill: fillCol, stroke: fillCol, lineWidth: 0.5 },
          });
        } else {
          if (di >= xLabels.length - 1) return null;
          const topSeg = sampleSplineSegment(upperCoords, di, tension);
          const botSeg = sampleSplineSegment(
            lowerCoords,
            di,
            tension,
          ).reverse();
          children.push({
            type: 'polygon',
            shape: { points: [...topSeg, ...botSeg] },
            style: {
              fill: fillCol,
              stroke: fillCol,
              lineWidth: 0.4,
            },
            emphasis: {
              style: { fill: layer.color },
            },
          });
          children.push({
            type: 'polyline',
            silent: true,
            shape: { points: topSeg },
            style: {
              stroke: addAlpha(theme.colorBgContainer, 0.65),
              lineWidth: 0.8,
              fill: 'none',
            },
          });
        }

        if (
          showSeriesLabels &&
          widestThick > 0 &&
          ((xLabels.length === 1 && di === 0) ||
            (xLabels.length > 1 &&
              di === Math.min(widestIdx, xLabels.length - 2)))
        ) {
          const topP = upperCoords[widestIdx];
          const botP = lowerCoords[widestIdx];
          const thickPx = Math.abs(botP[1] - topP[1]);
          if (thickPx >= 18) {
            const atLeftEdge = widestIdx === 0 && xLabels.length > 1;
            const atRightEdge =
              widestIdx === xLabels.length - 1 && xLabels.length > 1;
            const align = atLeftEdge
              ? 'left'
              : atRightEdge
                ? 'right'
                : 'center';
            const xOffset = atLeftEdge ? 8 : atRightEdge ? -8 : 0;
            children.push({
              type: 'text',
              silent: true,
              style: {
                text: layer.label,
                x: topP[0] + xOffset,
                y: (topP[1] + botP[1]) / 2,
                width: Math.max(40, Math.min(120, Math.round(width * 0.28))),
                overflow: 'truncate',
                textAlign: align,
                textVerticalAlign: 'middle',
                fill: getWcagContrastTextColor(layer.color),
                fontSize: 11,
                fontWeight: 600,
              },
            });
          }
        }

        return { type: 'group', children };
      },
      encode: { x: 0, y: [1, 2] },
      data: isActive
        ? xLabels.map((xl, xi) => ({
            name: layer.key,
            value: [xi, loArr[xi] ?? 0, hiArr[xi] ?? 0, layer.values[xi] ?? 0],
            xLabel: xl,
            layerName: layer.label,
            layerVal: layer.values[xi] ?? 0,
            layerColor: layer.color,
          }))
        : [],
    };
  });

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
    xAxis: {
      type: 'category',
      boundaryGap: xLabels.length <= 1,
      data: xLabels,
      axisLabel: {
        rotate: xAxisLabelRotation ?? 0,
        hideOverlap: true,
      },
    },
    yAxis: {
      type: 'value',
      scale: true,
      splitLine: { lineStyle: { type: 'dashed' } },
      axisLabel: {
        formatter: (v: number) => formatter(Math.abs(v)),
      },
    },
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'axis',
      axisPointer: { type: 'line' },
      show: !inContextMenu,
      formatter: (params: CallbackDataParams | CallbackDataParams[]) => {
        const arr = Array.isArray(params) ? params : [params];
        const first = arr[0];
        const d = first?.data as { xLabel?: string } | undefined;
        const xi =
          d?.xLabel !== undefined
            ? (xIndexMap.get(d.xLabel) ?? first?.dataIndex ?? 0)
            : (first?.dataIndex ?? 0);
        const xTitle = xLabels[xi];
        if (xTitle === undefined) return '';
        const rowsList: string[][] = [];
        layers
          .filter(l => !legendState || legendState[l.label] !== false)
          .map(l => ({
            label: l.label,
            val: l.values[xi] ?? 0,
            color: l.color,
          }))
          .sort((a, b) => b.val - a.val)
          .slice(0, 10)
          .forEach(item => {
            rowsList.push([
              `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${item.color};margin-right:6px;"></span>${item.label}`,
              formatter(item.val),
            ]);
          });
        return tooltipHtml(rowsList, xTitle);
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
