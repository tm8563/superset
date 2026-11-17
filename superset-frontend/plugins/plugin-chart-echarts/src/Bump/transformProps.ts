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
  getTimeFormatter,
  tooltipHtml,
} from '@superset-ui/core';
import type { ComposeOption } from 'echarts/core';
import type { LineSeriesOption } from 'echarts/charts';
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
import { getDefaultTooltip } from '../utils/tooltip';
import {
  BumpRankOrder,
  BumpTieMethod,
  BumpTransformedProps,
  DEFAULT_BUMP_FORM_DATA,
  EchartsBumpChartProps,
} from './types';

type EChartsOption = ComposeOption<LineSeriesOption>;

export interface BumpStepEntry {
  entity: string;
  entityKey: string;
  xLabel: string;
  value: number;
  rank: number;
}

export function computeBumpRanks(
  xLabels: string[],
  entities: { entity: string; entityKey: string }[],
  valueLookup: Map<string, Map<string, number>>,
  order: BumpRankOrder = 'desc',
  tieMethod: BumpTieMethod = 'competition',
): Map<string, Map<string, BumpStepEntry>> {
  const result = new Map<string, Map<string, BumpStepEntry>>();
  entities.forEach(e => result.set(e.entityKey, new Map()));

  xLabels.forEach(xLabel => {
    const scored = entities
      .map(e => ({
        ...e,
        value: valueLookup.get(xLabel)?.get(e.entityKey),
      }))
      .filter(
        (item): item is { entity: string; entityKey: string; value: number } =>
          item.value !== undefined && Number.isFinite(item.value),
      );

    scored.sort((a, b) =>
      order === 'asc' ? a.value - b.value : b.value - a.value,
    );

    let currentRank = 1;
    let distinctCount = 0;
    scored.forEach((item, idx) => {
      if (idx > 0 && item.value !== scored[idx - 1].value) {
        distinctCount += 1;
        currentRank = tieMethod === 'dense' ? distinctCount + 1 : idx + 1;
      }
      result.get(item.entityKey)!.set(xLabel, {
        entity: item.entity,
        entityKey: item.entityKey,
        xLabel,
        value: item.value,
        rank: currentRank,
      });
    });
  });

  return result;
}

export default function transformProps(
  chartProps: EchartsBumpChartProps,
): BumpTransformedProps {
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
    rankOrder,
    tieMethod,
    topN,
    smoothCurves,
    lineWidth,
    markerSize,
    showRankInMarker,
    showEndLabels,
    colorScheme,
    yAxisFormat,
    currencyFormat,
    xAxisLabelRotation,
    showLegend,
    legendOrientation,
    legendType,
    legendMargin,
    showSelectorLegend,
    legendSort,
  } = {
    ...DEFAULT_BUMP_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const xAxisCol = resolveXAxisColumn(formData, chartProps.rawFormData);
  const xAxisLabelCol = xAxisCol ? getColumnLabel(xAxisCol) : '';
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const timeFmt = getTimeFormatter(formData.xAxisTimeFormat);

  const xLabels: string[] = [];
  const xSeen = new Set<string>();
  const entityMap = new Map<
    string,
    { entity: string; entityKey: string; firstRow: (typeof data)[number] }
  >();
  const valueLookup = new Map<string, Map<string, number>>();

  const groupbyCols = ensureIsArray(groupby);
  const entityKeysForRows = buildCategoryKeys(
    data,
    groupbyCols,
    coltypeMapping,
    filterState,
  );

  data.forEach((datum, idx) => {
    const rawX = xAxisLabelCol ? datum[xAxisLabelCol] : undefined;
    const xLabel =
      rawX instanceof Date ||
      (typeof rawX === 'number' && coltypeMapping[xAxisLabelCol] === 2)
        ? timeFmt(rawX as number | Date)
        : rawX !== null && rawX !== undefined
          ? String(rawX)
          : t('All');
    if (!xSeen.has(xLabel)) {
      xSeen.add(xLabel);
      xLabels.push(xLabel);
    }

    const eLabel =
      entityKeysForRows.categories[idx] ||
      extractGroupbyLabel({
        datum,
        groupby: groupbyCols.map(getColumnLabel),
        coltypeMapping,
      });
    const eKey = entityKeysForRows.categoryKeys[idx];
    if (!entityMap.has(eKey)) {
      entityMap.set(eKey, { entity: eLabel, entityKey: eKey, firstRow: datum });
    }
    const val = readFiniteNumber(datum[metricLabel]);
    if (val !== null) {
      if (!valueLookup.has(xLabel)) {
        valueLookup.set(xLabel, new Map());
      }
      const prev = valueLookup.get(xLabel)!.get(eKey) ?? 0;
      valueLookup.get(xLabel)!.set(eKey, prev + val);
    }
  });

  const allEntities = Array.from(entityMap.values());
  const ranksByEntity = computeBumpRanks(
    xLabels,
    allEntities,
    valueLookup,
    rankOrder === 'asc' ? 'asc' : 'desc',
    tieMethod === 'dense' ? 'dense' : 'competition',
  );

  // Sort entities by best/average rank, optionally slicing to top N
  const scoredEntities = [...allEntities].sort((a, b) => {
    const aRanks = Array.from(
      ranksByEntity.get(a.entityKey)?.values() ?? [],
    ).map(r => r.rank);
    const bRanks = Array.from(
      ranksByEntity.get(b.entityKey)?.values() ?? [],
    ).map(r => r.rank);
    const avgA = aRanks.length
      ? aRanks.reduce((s, r) => s + r, 0) / aRanks.length
      : Number.POSITIVE_INFINITY;
    const avgB = bRanks.length
      ? bRanks.reduce((s, r) => s + r, 0) / bRanks.length
      : Number.POSITIVE_INFINITY;
    return avgA - avgB;
  });

  const capN = Number(topN);
  const retainedEntities =
    Number.isFinite(capN) && capN > 0
      ? scoredEntities.slice(0, Math.round(capN))
      : scoredEntities;

  // Recompute ranks strictly across retained entities only if topN trimmed entities cleanly,
  // or keep global rank? Keeping global rank over all entities lets user see true ranks even when trimmed!

  const { groupbyColumns, labelMap, selectedValues, getOpacity } =
    buildCategoryKeys(
      retainedEntities.map(e => e.firstRow),
      groupbyCols,
      coltypeMapping,
      filterState,
    );

  const colorScale = CategoricalColorNamespace.getScale(colorScheme as string);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);

  const { legendOption, legendPadding } = buildLegendAndGrid({
    showLegend: Boolean(showLegend),
    legendOrientation: legendOrientation!,
    legendType: legendType!,
    legendMargin,
    showSelectorLegend,
    legendSort,
    legendState,
    legendIndex,
    legendData: retainedEntities.map(e => e.entity),
    chartWidth: width,
    chartHeight: height,
    theme,
  });

  let maxRank = 1;
  retainedEntities.forEach(ent => {
    ranksByEntity.get(ent.entityKey)?.forEach(step => {
      maxRank = Math.max(maxRank, step.rank);
    });
  });

  const series: LineSeriesOption[] = retainedEntities.map(ent => {
    const color = colorScale(ent.entity, formData.sliceId);
    const opacity = getOpacity(ent.entityKey);
    const textInside = getWcagContrastTextColor(color);
    const stepMap = ranksByEntity.get(ent.entityKey)!;
    const lastValidIndex = xLabels.reduce(
      (last, xl, idx) => (stepMap.has(xl) ? idx : last),
      -1,
    );

    return {
      name: ent.entity,
      type: 'line',
      smooth: smoothCurves !== false ? 0.35 : false,
      symbol: 'circle',
      symbolSize: markerSize ?? 18,
      lineStyle: {
        width: lineWidth ?? 3,
        color,
        opacity,
      },
      itemStyle: {
        color,
        opacity,
        borderColor: theme.colorBgContainer,
        borderWidth: 1.5,
      },
      emphasis: {
        focus: 'series',
        lineStyle: {
          width: (lineWidth ?? 3) + 1.5,
        },
      },
      data: xLabels.map((xl, idx) => {
        const entry = stepMap.get(xl);
        if (!entry) return null;
        const isLast = idx === lastValidIndex && Boolean(showEndLabels);
        return {
          name: ent.entityKey,
          categoryKey: ent.entityKey,
          value: entry.rank,
          rawValue: entry.value,
          label: isLast
            ? {
                show: true,
                position: 'right' as const,
                distance: 8,
                color: theme.colorText,
                fontWeight: 600,
                formatter: () =>
                  showRankInMarker
                    ? `#${entry.rank} ${ent.entity}`
                    : ent.entity,
              }
            : showRankInMarker
              ? {
                  show: true,
                  position: 'inside' as const,
                  color: textInside,
                  fontSize: 10,
                  fontWeight: 700,
                  formatter: () => String(entry.rank),
                }
              : { show: false },
        };
      }),
    };
  });

  const endLabelPad = showEndLabels
    ? Math.min(150, Math.round(width * 0.2))
    : 32;

  const echartOptions: EChartsOption = {
    grid: {
      ...defaultGrid,
      containLabel: true,
      top: theme.sizeUnit * 6 + legendPadding.top,
      bottom: theme.sizeUnit * 6 + legendPadding.bottom,
      left: theme.sizeUnit * 5 + legendPadding.left,
      right: endLabelPad + legendPadding.right,
    },
    legend: legendOption,
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: xLabels,
      axisTick: { show: false },
      axisLabel: {
        rotate: xAxisLabelRotation ?? 0,
        interval: 0,
        hideOverlap: true,
      },
      splitLine: {
        show: true,
        lineStyle: { color: theme.colorBorderSecondary, type: 'dotted' },
      },
    },
    yAxis: {
      type: 'value',
      inverse: true,
      min: 1,
      max: Math.max(2, maxRank),
      minInterval: 1,
      splitLine: {
        show: true,
        lineStyle: { type: 'dashed', color: theme.colorBorderSecondary },
      },
      axisLabel: {
        formatter: (v: number) =>
          Number.isInteger(v) && v >= 1 && v <= Math.max(1, maxRank)
            ? `#${v}`
            : '',
      },
    },
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      trigger: 'axis',
      show: !inContextMenu,
      formatter: (params: CallbackDataParams | CallbackDataParams[]) => {
        const list = ensureIsArray(params);
        if (!list.length) return '';
        const xIdx =
          typeof list[0].dataIndex === 'number' ? list[0].dataIndex : -1;
        const xl = xLabels[xIdx];
        if (!xl) return '';
        const prevXl = xIdx > 0 ? xLabels[xIdx - 1] : undefined;

        const rankedAtStep = retainedEntities
          .map(ent => {
            const cur = ranksByEntity.get(ent.entityKey)?.get(xl);
            const prev = prevXl
              ? ranksByEntity.get(ent.entityKey)?.get(prevXl)
              : undefined;
            return { ent, cur, prev };
          })
          .filter((x): x is typeof x & { cur: BumpStepEntry } => Boolean(x.cur))
          .sort((a, b) => a.cur.rank - b.cur.rank);

        const tipRows = rankedAtStep.map(({ ent, cur, prev }) => {
          let shift = '';
          if (prev) {
            const delta = prev.rank - cur.rank;
            if (delta > 0) shift = ` (▲ +${delta})`;
            else if (delta < 0) shift = ` (▼ ${delta})`;
          }
          return [`#${cur.rank} ${ent.entity}${shift}`, formatter(cur.value)];
        });
        return tooltipHtml(tipRows, xl);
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
