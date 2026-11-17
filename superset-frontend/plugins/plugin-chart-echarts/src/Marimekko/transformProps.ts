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
import {
  computeMarimekkoLayout,
  MarimekkoColumnInput,
  MarimekkoTile,
} from '../utils/statsMath';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_MARIMEKKO_FORM_DATA,
  EchartsMarimekkoChartProps,
  MarimekkoTransformedProps,
} from './types';

type EChartsOption = ComposeOption<CustomSeriesOption>;

export default function transformProps(
  chartProps: EchartsMarimekkoChartProps,
): MarimekkoTransformedProps {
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
    widthMetric,
    colorScheme,
    normalizeY,
    topNColumns,
    topNStacks,
    showTileLabels,
    showColumnHeaders,
    tileGapPx,
    yAxisFormat,
    currencyFormat,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_MARIMEKKO_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const xAxisCol = resolveXAxisColumn(formData, rawFormData);
  const rawGroupbyCols = ensureIsArray(groupby);
  const effectiveXCol = xAxisCol ?? rawGroupbyCols[0];
  const stackCols = xAxisCol ? rawGroupbyCols : rawGroupbyCols.slice(1);
  const xLabels = effectiveXCol ? [getColumnLabel(effectiveXCol)] : [];
  const stackLabels = stackCols.map(getColumnLabel);

  const metricLabel = metric ? getMetricLabel(metric) : '';
  const widthMetricLabel = widthMetric ? getMetricLabel(widthMetric) : '';
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const colMap = new Map<
    string,
    {
      label: string;
      sampleDatum: DataRecord;
      widthExplicitSum: number;
      hasExplicitW: boolean;
      ySum: number;
      stacks: Record<string, number>;
    }
  >();
  const stackTotals = new Map<
    string,
    { total: number; sampleDatum: DataRecord }
  >();

  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null) return;
    const posY = Math.max(0, val);
    const wVal = widthMetricLabel
      ? readFiniteNumber(datum[widthMetricLabel])
      : null;

    const colLabel = xLabels.length
      ? extractGroupbyLabel({ datum, groupby: xLabels, coltypeMapping })
      : t('All');
    const stackLabel = stackLabels.length
      ? extractGroupbyLabel({ datum, groupby: stackLabels, coltypeMapping })
      : metricLabel || t('Segment');

    let col = colMap.get(colLabel);
    if (!col) {
      col = {
        label: colLabel,
        sampleDatum: datum,
        widthExplicitSum: 0,
        hasExplicitW: false,
        ySum: 0,
        stacks: {},
      };
      colMap.set(colLabel, col);
    }
    col.ySum += posY;
    if (wVal !== null && wVal > 0) {
      col.widthExplicitSum += wVal;
      col.hasExplicitW = true;
    }
    col.stacks[stackLabel] = (col.stacks[stackLabel] ?? 0) + posY;

    const exStack = stackTotals.get(stackLabel);
    if (exStack) {
      exStack.total += posY;
    } else {
      stackTotals.set(stackLabel, {
        total: posY,
        sampleDatum: datum,
      });
    }
  });

  const maxStacks = Math.max(1, topNStacks ?? 8);
  const orderedStacks = Array.from(stackTotals.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, maxStacks);
  const activeStackNames = orderedStacks
    .map(([name]) => name)
    .filter(name => !legendState || legendState[name] !== false);

  const stackColsForFilter = stackCols.length
    ? stackCols
    : effectiveXCol
      ? [effectiveXCol]
      : [];
  const stackSampleRows = orderedStacks.map(([, s]) => s.sampleDatum);
  const colSampleRows = Array.from(colMap.values()).map(c => c.sampleDatum);
  const { groupbyColumns, categoryKeys, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(
      stackCols.length ? stackSampleRows : colSampleRows,
      stackColsForFilter,
      coltypeMapping,
      filterState,
    );
  const filterKeyOf = new Map<string, string>();
  if (stackCols.length) {
    orderedStacks.forEach(([name], i) => {
      if (categoryKeys[i]) filterKeyOf.set(name, categoryKeys[i]);
    });
  } else {
    Array.from(colMap.keys()).forEach((colLabel, i) => {
      if (categoryKeys[i]) filterKeyOf.set(colLabel, categoryKeys[i]);
    });
  }

  const maxCols = Math.max(1, topNColumns ?? 8);
  const colInputs: MarimekkoColumnInput[] = Array.from(colMap.values())
    .map(c => ({
      key: c.label,
      label: c.label,
      filters: { [xLabels[0] ?? 'col']: c.label },
      widthValue: c.hasExplicitW ? c.widthExplicitSum : c.ySum,
      stacks: c.stacks,
    }))
    .sort((a, b) => b.widthValue - a.widthValue)
    .slice(0, maxCols);

  const { tiles, colBands, maxY } = computeMarimekkoLayout(
    colInputs,
    activeStackNames,
    Boolean(normalizeY),
  );

  const { legendOption, legendPadding } = buildLegendAndGrid({
    legendData: orderedStacks.map(([name]) => name),
    showLegend: Boolean(showLegend && orderedStacks.length > 1),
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

  const gap = tileGapPx ?? 2;

  const series: CustomSeriesOption[] = orderedStacks.map(([stackName]) => {
    const color = colorFn(stackName, formData.sliceId);
    const stackTiles = tiles.filter(tItem => tItem.stackName === stackName);
    return {
      type: 'custom',
      name: stackName,
      renderItem: (_params, api) => {
        const idx = _params.dataIndex;
        const tile = stackTiles[idx];
        if (!tile) return null;

        const pBL = api.coord([tile.x0, tile.y0]);
        const pTR = api.coord([tile.x1, tile.y1]);
        const rx = Math.min(pBL[0], pTR[0]) + gap * 0.5;
        const ry = Math.min(pBL[1], pTR[1]) + gap * 0.5;
        const rw = Math.max(1, Math.abs(pTR[0] - pBL[0]) - gap);
        const rh = Math.max(1, Math.abs(pBL[1] - pTR[1]) - gap);
        const rawFilterLabel = stackCols.length
          ? tile.stackName
          : tile.colLabel;
        const filterKey = filterKeyOf.get(rawFilterLabel) ?? rawFilterLabel;
        const opacity = 0.92 * getOpacity(filterKey);

        const children: any[] = [
          {
            type: 'rect',
            shape: { x: rx, y: ry, width: rw, height: rh, r: 2 },
            style: {
              fill: addAlpha(color, opacity),
              stroke: theme.colorBgContainer,
              lineWidth: 1,
            },
            emphasis: {
              style: {
                fill: color,
                stroke: theme.colorText,
                lineWidth: 1.5,
              },
            },
          },
        ];

        if (showTileLabels && rw >= 38 && rh >= 18) {
          children.push({
            type: 'text',
            silent: true,
            style: {
              text:
                rh >= 32
                  ? `${tile.cellColPct.toFixed(0)}%`
                  : `${tile.cellColPct.toFixed(0)}%`,
              x: rx + rw / 2,
              y: ry + rh / 2,
              textAlign: 'center',
              textVerticalAlign: 'middle',
              fill: getWcagContrastTextColor(color),
              fontSize: 11,
              fontWeight: 600,
            },
          });
        }

        return { type: 'group', children };
      },
      encode: { x: [0, 1], y: [2, 3] },
      data: stackTiles.map(tile => {
        const rawFilterLabel = stackCols.length
          ? tile.stackName
          : tile.colLabel;
        return {
          name: filterKeyOf.get(rawFilterLabel) ?? rawFilterLabel,
          value: [tile.x0, tile.x1, tile.y0, tile.y1],
          tile,
        };
      }),
    };
  });

  if (showColumnHeaders && colBands.length) {
    series.push({
      type: 'custom',
      name: t('Columns'),
      silent: true,
      z: 6,
      renderItem: (params, api) => {
        const band = colBands[params.dataIndex];
        if (!band) return null;
        const pLeft = api.coord([band.x0, normalizeY ? 100 : maxY]);
        const pRight = api.coord([band.x1, normalizeY ? 100 : maxY]);
        const bandW = Math.abs(pRight[0] - pLeft[0]);
        if (bandW < 28) return null;
        const midX = (pLeft[0] + pRight[0]) / 2;
        return {
          type: 'text',
          style: {
            text: `${band.label} (${band.widthPct.toFixed(0)}%)`,
            x: midX,
            y: pLeft[1] - 8,
            width: Math.max(20, bandW - 4),
            overflow: 'truncate',
            textAlign: 'center',
            textVerticalAlign: 'bottom',
            fill: theme.colorText,
            fontSize: 11,
            fontWeight: 600,
          },
        };
      },
      data: colBands.map(b => [b.x0, b.x1, maxY]),
    });
  }

  const echartOptions: EChartsOption = {
    grid: {
      ...defaultGrid,
      containLabel: true,
      top: theme.sizeUnit * (showColumnHeaders ? 9 : 6) + legendPadding.top,
      bottom: theme.sizeUnit * 6 + legendPadding.bottom,
      left: theme.sizeUnit * 5 + legendPadding.left,
      right: theme.sizeUnit * 5 + legendPadding.right,
    },
    legend: legendOption,
    xAxis: {
      type: 'value',
      min: 0,
      max: 100,
      splitLine: { show: false },
      axisLabel: {
        formatter: (v: number) => `${Math.round(v)}%`,
      },
      name: t('Column Share (%)'),
      nameLocation: 'middle',
      nameGap: 24,
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: normalizeY ? 100 : maxY * 1.05 || 1,
      splitLine: { lineStyle: { type: 'dashed' } },
      axisLabel: {
        formatter: (v: number) =>
          normalizeY ? `${Math.round(v)}%` : formatter(v),
      },
    },
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'item',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams) => {
        const tile = (params.data as { tile?: MarimekkoTile })?.tile;
        if (!tile) return '';
        const rowsList: string[][] = [
          [t('Column Width Share'), `${tile.colWidthPct.toFixed(1)}%`],
          [metricLabel || t('Value'), formatter(tile.rawCellValue)],
          [t('Column Segment Share'), `${tile.cellColPct.toFixed(1)}%`],
          [t('Column Total'), formatter(tile.colTotalY)],
        ];
        return tooltipHtml(rowsList, `${tile.colLabel} · ${tile.stackName}`);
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
