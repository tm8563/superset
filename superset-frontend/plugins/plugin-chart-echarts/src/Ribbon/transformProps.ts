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
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_RIBBON_FORM_DATA,
  EchartsRibbonChartProps,
  RibbonRankOrder,
  RibbonTransformedProps,
} from './types';

type EChartsOption = ComposeOption<CustomSeriesOption>;

export interface RibbonBand {
  entity: string;
  entityKey: string;
  xIndex: number;
  xLabel: string;
  value: number;
  pct: number;
  rank: number;
  prevRank?: number;
  rankDelta?: number;
  yBottom: number;
  yTop: number;
}

export interface RibbonLayoutResult {
  bandsByEntity: Map<string, RibbonBand[]>;
  maxStack: number;
}

/**
 * Stack each period bottom-to-top so the highest-ranked category ALWAYS sits
 * at the very top crown (`yTop = periodTotal`), matching Power BI's Ribbon Chart.
 */
export function computeRibbonLayout(
  xLabels: string[],
  entities: { entity: string; entityKey: string }[],
  valueLookup: Map<string, Map<string, number>>,
  rankOrder: RibbonRankOrder = 'desc',
  normalizePercent = false,
): RibbonLayoutResult {
  const bandsByEntity = new Map<string, RibbonBand[]>();
  entities.forEach(e => bandsByEntity.set(e.entityKey, []));

  const prevRankMap = new Map<string, number>();
  let maxStack = normalizePercent ? 100 : 0;

  xLabels.forEach((xLabel, xIndex) => {
    const items = entities
      .map(e => ({
        ...e,
        value: Math.max(0, valueLookup.get(xLabel)?.get(e.entityKey) ?? 0),
        present: valueLookup.get(xLabel)?.has(e.entityKey) ?? false,
      }))
      .filter(item => item.present);

    const ranked = [...items].sort((a, b) =>
      rankOrder === 'asc' ? a.value - b.value : b.value - a.value,
    );
    const rankOf = new Map<string, number>();
    ranked.forEach((item, idx) => rankOf.set(item.entityKey, idx + 1));

    const totalVal = ranked.reduce((acc, item) => acc + item.value, 0);
    if (!normalizePercent && totalVal > maxStack) {
      maxStack = totalVal;
    }

    // Reverse rank order when stacking upward so Rank #1 always occupies the topmost band
    let cursor = 0;
    const bottomToTop = [...ranked].reverse();
    bottomToTop.forEach(item => {
      const rank = rankOf.get(item.entityKey)!;
      const pct = totalVal > 0 ? (item.value / totalVal) * 100 : 0;
      const span = normalizePercent ? pct : item.value;
      const yBottom = cursor;
      const yTop = cursor + span;
      cursor = yTop;

      const prevRank = prevRankMap.get(item.entityKey);
      const rankDelta = prevRank !== undefined ? prevRank - rank : undefined;
      prevRankMap.set(item.entityKey, rank);

      bandsByEntity.get(item.entityKey)!.push({
        entity: item.entity,
        entityKey: item.entityKey,
        xIndex,
        xLabel,
        value: item.value,
        pct,
        rank,
        prevRank,
        rankDelta,
        yBottom,
        yTop,
      });
    });
  });

  return { bandsByEntity, maxStack: maxStack > 0 ? maxStack : 1 };
}

export default function transformProps(
  chartProps: EchartsRibbonChartProps,
): RibbonTransformedProps {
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
    normalizePercent,
    ribbonOpacity,
    columnWidthPct,
    topN,
    showValues,
    xAxisLabelRotation,
    yAxisFormat,
    currencyFormat,
    colorScheme,
    legendOrientation,
    legendMargin,
    legendType,
    showLegend,
  } = { ...DEFAULT_RIBBON_FORM_DATA, ...formData };

  const xAxisColumn = resolveXAxisColumn(formData);
  const xAxisColLabel = xAxisColumn
    ? getColumnLabel(xAxisColumn)
    : '__timestamp';
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const timeFormatter = getTimeFormatter();

  const xLabels: string[] = [];
  const xSeen = new Set<string>();
  const entityMeta = new Map<
    string,
    {
      entity: string;
      entityKey: string;
      total: number;
      datum: Record<string, unknown>;
    }
  >();
  const valueLookup = new Map<string, Map<string, number>>();
  const { groupbyLabels } = buildCategoryKeys(
    data,
    groupby,
    coltypeMapping,
    filterState,
  );

  data.forEach(datum => {
    const rawX = Object.hasOwn(datum, xAxisColLabel)
      ? datum[xAxisColLabel]
      : datum.__timestamp;
    const xLabel =
      rawX instanceof Date ||
      (typeof rawX === 'number' && coltypeMapping[xAxisColLabel] === 2)
        ? timeFormatter(rawX as number)
        : String(rawX ?? '');
    if (!xLabel) return;
    if (!xSeen.has(xLabel)) {
      xSeen.add(xLabel);
      xLabels.push(xLabel);
    }

    const val = readFiniteNumber(datum[metricLabel]);
    if (val === null) return;

    const entity =
      groupbyLabels.length > 0
        ? extractGroupbyLabel({ datum, groupby: groupbyLabels, coltypeMapping })
        : metricLabel;
    const entityKey = `${entity}__${JSON.stringify(
      groupbyLabels.map(col =>
        Object.hasOwn(datum, col) ? datum[col] : undefined,
      ),
    )}`;

    if (!valueLookup.has(xLabel)) {
      valueLookup.set(xLabel, new Map());
    }
    const prev = valueLookup.get(xLabel)!.get(entityKey) ?? 0;
    valueLookup.get(xLabel)!.set(entityKey, prev + val);

    const existing = entityMeta.get(entityKey);
    if (existing) {
      existing.total += val;
    } else {
      entityMeta.set(entityKey, { entity, entityKey, total: val, datum });
    }
  });

  const entities = [...entityMeta.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, Math.max(2, topN ?? 10));

  const labelMap: Record<string, string[]> = {};
  const selectedValues: Record<number, string> = {};
  const selectedList = ensureIsArray(
    filterState?.selectedValues as string[] | undefined,
  );
  entities.forEach((e, idx) => {
    labelMap[e.entityKey] = groupbyLabels.map(col =>
      Object.hasOwn(e.datum, col) ? String(e.datum[col] ?? '') : '',
    );
    if (selectedList.includes(e.entityKey)) {
      selectedValues[idx] = e.entityKey;
    }
  });

  const { bandsByEntity } = computeRibbonLayout(
    xLabels,
    entities,
    valueLookup,
    rankOrder ?? 'desc',
    Boolean(normalizePercent),
  );

  const colorScale = CategoricalColorNamespace.getScale(colorScheme);
  const formatter = buildCurrencyAwareFormatter(
    normalizePercent ? ',.1f' : yAxisFormat,
    normalizePercent ? undefined : currencyFormat,
  );
  const { legendOption, legendPadding } = buildLegendAndGrid({
    theme,
    showLegend: showLegend ?? true,
    legendOrientation: legendOrientation!,
    legendMargin,
    legendType: legendType!,
    legendData: entities.map(e => e.entity),
    legendState,
    legendIndex,
    chartWidth: width,
    chartHeight: height,
  });

  const halfBarRatio = Math.max(
    0.1,
    Math.min(0.38, ((columnWidthPct ?? 48) / 100) * 0.5),
  );
  const ribOpacity = Math.max(0.1, Math.min(0.85, ribbonOpacity ?? 0.36));

  const series: CustomSeriesOption[] = entities.map(ent => {
    const color = colorScale(ent.entity, formData.sliceId);
    const dimmed =
      selectedList.length > 0 && !selectedList.includes(ent.entityKey);
    const baseOpacity = dimmed ? 0.25 : 0.94;
    const ribFillOpacity = dimmed ? 0.08 : ribOpacity;
    const entityBands = bandsByEntity.get(ent.entityKey) ?? [];
    const bandByX = new Map<number, RibbonBand>(
      entityBands.map(b => [b.xIndex, b]),
    );

    const seriesData = xLabels.map((_, xi) => {
      const b = bandByX.get(xi);
      const next = bandByX.get(xi + 1);
      return {
        name: ent.entityKey,
        categoryKey: ent.entityKey,
        value: [
          xi,
          b?.yBottom ?? 0,
          b?.yTop ?? 0,
          next ? 1 : 0,
          next?.yBottom ?? 0,
          next?.yTop ?? 0,
          b ? 1 : 0,
        ],
        band: b,
      };
    });

    return {
      name: ent.entity,
      type: 'custom',
      coordinateSystem: 'cartesian2d',
      z: 3,
      renderItem: (_params, api) => {
        const xi = Number(api.value(0));
        const yb = Number(api.value(1));
        const yt = Number(api.value(2));
        const hasNext = Number(api.value(3)) === 1;
        const nyb = Number(api.value(4));
        const nyt = Number(api.value(5));
        const hasSelf = Number(api.value(6)) === 1;

        const categoryStepPx = Number(
          (api.size?.([1, 0]) as number[] | undefined)?.[0] ?? 60,
        );
        const halfW = Math.max(6, categoryStepPx * halfBarRatio);
        const topLeft = api.coord([xi, yt]);
        const bottomRight = api.coord([xi, yb]);
        const xCenter = topLeft[0];
        const barH = Math.max(0, bottomRight[1] - topLeft[1]);

        const children: any[] = [];

        if (hasSelf && hasNext) {
          const nTop = api.coord([xi + 1, nyt]);
          const nBot = api.coord([xi + 1, nyb]);
          const x0 = xCenter + halfW;
          const x1 = nTop[0] - halfW;
          const cx = (x0 + x1) / 2;
          if (x1 > x0) {
            const pathData = [
              `M ${x0} ${topLeft[1]}`,
              `C ${cx} ${topLeft[1]}, ${cx} ${nTop[1]}, ${x1} ${nTop[1]}`,
              `L ${x1} ${nBot[1]}`,
              `C ${cx} ${nBot[1]}, ${cx} ${bottomRight[1]}, ${x0} ${bottomRight[1]}`,
              'Z',
            ].join(' ');
            children.push({
              type: 'path',
              shape: { pathData },
              style: {
                fill: color,
                opacity: ribFillOpacity,
              },
            });
          }
        }

        if (hasSelf && barH > 0.5) {
          const band = bandByX.get(xi);
          const showLbl = Boolean(showValues && barH >= 18);
          children.push({
            type: 'rect',
            shape: {
              x: xCenter - halfW,
              y: topLeft[1],
              width: halfW * 2,
              height: barH,
              r: 3,
            },
            style: {
              fill: color,
              opacity: baseOpacity,
              stroke: theme.colorBgContainer,
              lineWidth: 1,
            },
            textConfig: showLbl ? { position: 'inside' } : undefined,
            textContent:
              showLbl && band
                ? {
                    type: 'text',
                    style: {
                      text: `#${band.rank}`,
                      fill: getWcagContrastTextColor(color),
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  }
                : undefined,
          });
        }

        if (!children.length) return null;
        return { type: 'group', children };
      },
      encode: { x: 0, y: [1, 2] },
      data: seriesData,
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
    tooltip: {
      ...getDefaultTooltip(refs),
      appendToBody: true,
      show: !inContextMenu,
      trigger: 'item',
      formatter: (params: CallbackDataParams) => {
        const band = (params.data as { band?: RibbonBand } | undefined)?.band;
        if (!band) return '';
        const rows: string[][] = [
          [t('Rank'), `#${band.rank}`],
          [
            normalizePercent ? `${metricLabel} (%)` : metricLabel || t('Value'),
            normalizePercent
              ? `${band.pct.toFixed(1)}%`
              : formatter(band.value),
          ],
          [t('Share'), `${band.pct.toFixed(1)}%`],
        ];
        if (band.rankDelta !== undefined) {
          const changeText =
            band.rankDelta > 0
              ? `▲ +${band.rankDelta} (${t('from')} #${band.prevRank})`
              : band.rankDelta < 0
                ? `▼ ${band.rankDelta} (${t('from')} #${band.prevRank})`
                : `— ${t('unchanged')}`;
          rows.push([t('Rank Change'), changeText]);
        }
        return tooltipHtml(rows, `${band.entity} · ${band.xLabel}`);
      },
    },
    xAxis: {
      type: 'category',
      data: xLabels,
      axisLabel: {
        rotate: xAxisLabelRotation ?? 0,
      },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: normalizePercent ? 100 : undefined,
      axisLabel: {
        formatter: (val: number) =>
          normalizePercent ? `${val}%` : formatter(Number(val)),
      },
    },
    series,
  };

  return {
    coltypeMapping,
    echartOptions,
    emitCrossFilters,
    formData,
    groupby: groupbyLabels,
    height,
    labelMap,
    onContextMenu,
    onLegendScroll,
    onLegendStateChanged,
    refs,
    selectedValues,
    setDataMask,
    width,
  };
}
