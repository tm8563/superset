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
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { getDefaultTooltip } from '../utils/tooltip';
import {
  DEFAULT_DOT_PLOT_FORM_DATA,
  DotPlotTransformedProps,
  EchartsDotPlotChartProps,
} from './types';

type EChartsOption = ComposeOption<ScatterSeriesOption | CustomSeriesOption>;

export function computeUnitDotScale(
  values: number[],
  explicitUnit?: number | null,
): number {
  if (
    explicitUnit !== undefined &&
    explicitUnit !== null &&
    Number.isFinite(explicitUnit) &&
    explicitUnit > 0
  ) {
    return explicitUnit;
  }
  const maxVal = Math.max(
    ...values.filter(v => Number.isFinite(v) && v > 0),
    0,
  );
  if (maxVal <= 0) return 1;
  const raw = maxVal / 15;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}

export default function transformProps(
  chartProps: EchartsDotPlotChartProps,
): DotPlotTransformedProps {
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
    seriesColumns,
    metrics,
    dotPlotMode,
    orientation,
    dotSize,
    showStems,
    showMeanMarker,
    unitValue,
    xAxisLabelRotation,
    yAxisFormat,
    currencyFormat,
    colorScheme,
    legendOrientation,
    legendMargin,
    legendType,
    showLegend,
  } = { ...DEFAULT_DOT_PLOT_FORM_DATA, ...formData };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const { groupbyLabels, labelMap: rowLabelMap } = buildCategoryKeys(
    data,
    groupby,
    coltypeMapping,
    filterState,
  );

  const seriesColLabels = ensureIsArray(seriesColumns).map(getColumnLabel);
  const metricLabels = ensureIsArray(metrics).map(getMetricLabel);
  const isHorizontal = orientation === OrientationType.Horizontal;

  const catOrder: string[] = [];
  const catKeyByLabel = new Map<string, string>();
  const labelMap: Record<string, string[]> = {};
  const valueGrid = new Map<string, Map<string, number>>();
  const seriesNamesSet = new Set<string>();

  data.forEach(datum => {
    const catLabel =
      groupbyLabels.length > 0
        ? extractGroupbyLabel({ datum, groupby: groupbyLabels, coltypeMapping })
        : t('Total');
    const catKey = `${catLabel}__${JSON.stringify(
      groupbyLabels.map(col =>
        Object.hasOwn(datum, col) ? datum[col] : undefined,
      ),
    )}`;
    if (!catKeyByLabel.has(catLabel)) {
      catKeyByLabel.set(catLabel, catKey);
      catOrder.push(catLabel);
      labelMap[catKey] = groupbyLabels.map(col =>
        Object.hasOwn(datum, col) ? String(datum[col] ?? '') : '',
      );
    }

    if (!valueGrid.has(catLabel)) {
      valueGrid.set(catLabel, new Map());
    }

    if (seriesColLabels.length > 0 && metricLabels.length > 0) {
      const sLabel = extractGroupbyLabel({
        datum,
        groupby: seriesColLabels,
        coltypeMapping,
      });
      const v = readFiniteNumber(datum[metricLabels[0]]);
      if (v !== null) {
        seriesNamesSet.add(sLabel);
        valueGrid
          .get(catLabel)!
          .set(sLabel, (valueGrid.get(catLabel)!.get(sLabel) ?? 0) + v);
      }
    } else if (metricLabels.length > 0) {
      metricLabels.forEach(m => {
        const v = readFiniteNumber(datum[m]);
        if (v !== null) {
          seriesNamesSet.add(m);
          valueGrid.get(catLabel)!.set(m, v);
        }
      });
    }
  });

  const selectedList = ensureIsArray(
    filterState?.selectedValues as string[] | undefined,
  );
  const selectedValues = selectedList.reduce<Record<number, string>>(
    (acc, val) => {
      const idx = Object.values(rowLabelMap).length
        ? catOrder.findIndex(c => catKeyByLabel.get(c) === val)
        : -1;
      return idx >= 0 ? { ...acc, [idx]: val } : acc;
    },
    {},
  );

  const seriesNames = [...seriesNamesSet];
  const colorScale = CategoricalColorNamespace.getScale(colorScheme);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const dotDia = Math.max(6, Math.min(24, dotSize ?? 12));

  const { legendOption, legendPadding } = buildLegendAndGrid({
    theme,
    showLegend: (showLegend ?? true) && seriesNames.length > 1,
    legendOrientation: legendOrientation!,
    legendMargin,
    legendType: legendType!,
    legendData: seriesNames,
    legendState,
    legendIndex,
    chartWidth: width,
    chartHeight: height,
  });

  const series: (ScatterSeriesOption | CustomSeriesOption)[] = [];
  let maxUnitDots = 0;
  let unitSizeUsed = 1;

  if (dotPlotMode === 'unit_stack' && metricLabels.length > 0) {
    const totals = catOrder.map(cat => {
      const row = valueGrid.get(cat);
      if (!row) return 0;
      if (seriesNames.length === 1) return row.get(seriesNames[0]) ?? 0;
      return [...row.values()].reduce((a, b) => a + b, 0);
    });
    unitSizeUsed = computeUnitDotScale(totals, readFiniteNumber(unitValue));

    seriesNames.forEach(sName => {
      const color = colorScale(sName, formData.sliceId);
      const pts: {
        value: [number | string, number | string];
        categoryKey: string;
        catLabel: string;
        rawVal: number;
      }[] = [];

      catOrder.forEach((cat, ci) => {
        const catKey = catKeyByLabel.get(cat) ?? cat;
        const val = valueGrid.get(cat)?.get(sName) ?? 0;
        const nDots = Math.max(0, Math.min(22, Math.round(val / unitSizeUsed)));
        if (nDots > maxUnitDots) maxUnitDots = nDots;
        for (let k = 1; k <= nDots; k += 1) {
          pts.push({
            value: isHorizontal ? [k, ci] : [ci, k],
            categoryKey: catKey,
            catLabel: cat,
            rawVal: val,
          });
        }
      });

      series.push({
        name: sName,
        type: 'scatter',
        symbolSize: dotDia,
        itemStyle: {
          color,
          opacity: 0.92,
          borderColor: theme.colorBgContainer,
          borderWidth: 1,
        },
        data: pts.map(p => ({
          name: p.categoryKey,
          categoryKey: p.categoryKey,
          value: p.value,
          rawVal: p.rawVal,
          catLabel: p.catLabel,
          seriesName: sName,
          unitSizeUsed,
        })),
      });
    });
  } else {
    const nSeries = Math.max(1, seriesNames.length);
    seriesNames.forEach((sName, si) => {
      const color = colorScale(sName, formData.sliceId);
      const offsetFrac =
        nSeries > 1 ? ((si - (nSeries - 1) / 2) / nSeries) * 0.44 : 0;

      const pts = catOrder
        .map((cat, ci) => {
          const val = valueGrid.get(cat)?.get(sName);
          if (val === undefined) return null;
          const catKey = catKeyByLabel.get(cat) ?? cat;
          const dimmed =
            selectedList.length > 0 && !selectedList.includes(catKey);
          const pos = ci + offsetFrac;
          return {
            name: catKey,
            categoryKey: catKey,
            catLabel: cat,
            seriesName: sName,
            rawVal: val,
            value: isHorizontal ? [val, pos] : [pos, val],
            itemStyle: {
              color,
              opacity: dimmed ? 0.25 : 0.95,
              borderColor: theme.colorBgContainer,
              borderWidth: 1.5,
            },
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (showStems) {
        series.push({
          type: 'custom',
          name: `${sName}__stems`,
          silent: true,
          z: 1,
          tooltip: { show: false },
          renderItem: (_params, api) => {
            const cPos = Number(api.value(0));
            const mVal = Number(api.value(1));
            const base = api.coord(isHorizontal ? [0, cPos] : [cPos, 0]);
            const tip = api.coord(isHorizontal ? [mVal, cPos] : [cPos, mVal]);
            return {
              type: 'line',
              shape: { x1: base[0], y1: base[1], x2: tip[0], y2: tip[1] },
              style: { stroke: color, lineWidth: 1.5, opacity: 0.35 },
            };
          },
          data: pts.map(p =>
            isHorizontal ? [p.value[1], p.value[0]] : [p.value[0], p.value[1]],
          ),
        });
      }

      series.push({
        name: sName,
        type: 'scatter',
        symbolSize: dotDia,
        z: 3,
        data: pts,
      });
    });

    if (showMeanMarker && seriesNames.length > 1) {
      const meanPts = catOrder.map((cat, ci) => {
        const vals = seriesNames
          .map(s => valueGrid.get(cat)?.get(s))
          .filter((v): v is number => v !== undefined);
        const avg = vals.length
          ? vals.reduce((a, b) => a + b, 0) / vals.length
          : 0;
        return {
          name: catKeyByLabel.get(cat) ?? cat,
          categoryKey: catKeyByLabel.get(cat) ?? cat,
          catLabel: cat,
          seriesName: t('Category Mean'),
          rawVal: avg,
          value: isHorizontal ? [avg, ci] : [ci, avg],
        };
      });
      series.push({
        name: t('Mean'),
        type: 'scatter',
        symbol: 'diamond',
        symbolSize: dotDia + 2,
        z: 4,
        itemStyle: {
          color: theme.colorText,
          borderColor: theme.colorBgContainer,
          borderWidth: 1,
        },
        data: meanPts,
      });
    }
  }

  const catAxis: any = {
    type: dotPlotMode === 'unit_stack' ? 'category' : 'value',
    min: dotPlotMode === 'unit_stack' ? undefined : -0.5,
    max:
      dotPlotMode === 'unit_stack'
        ? undefined
        : Math.max(0.5, catOrder.length - 0.5),
    // Ticks start at `min` (-0.5); step 0.5 hits every integer category index (0, 1, 2...).
    interval: dotPlotMode === 'unit_stack' ? undefined : 0.5,
    axisTick: { show: false },
    data: dotPlotMode === 'unit_stack' ? catOrder : undefined,
    axisLabel: {
      rotate: xAxisLabelRotation ?? 0,
      interval: 0,
      formatter: (val: number | string) => {
        if (dotPlotMode === 'unit_stack') return String(val);
        const idx = Math.round(Number(val));
        if (Math.abs(Number(val) - idx) > 0.01) return '';
        return catOrder[idx] ?? '';
      },
    },
    splitLine: {
      show: dotPlotMode === 'unit_stack',
      lineStyle: { color: theme.colorBorderSecondary, type: 'dashed' },
    },
  };

  const valAxis: any = {
    type: 'value',
    min: dotPlotMode === 'unit_stack' ? 0 : undefined,
    max:
      dotPlotMode === 'unit_stack' ? Math.max(5, maxUnitDots + 1) : undefined,
    name:
      dotPlotMode === 'unit_stack'
        ? t('1 dot ≈ %s', formatter(unitSizeUsed))
        : undefined,
    axisLabel: {
      formatter: (v: number) =>
        dotPlotMode === 'unit_stack' ? String(v) : formatter(Number(v)),
    },
  };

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
        const d = params.data as {
          catLabel?: string;
          seriesName?: string;
          rawVal?: number;
          unitSizeUsed?: number;
        } | null;
        if (!d || d.rawVal === undefined) return '';
        const rows: string[][] = [
          [d.seriesName || t('Value'), formatter(d.rawVal)],
        ];
        if (dotPlotMode === 'unit_stack' && d.unitSizeUsed) {
          rows.push([t('Unit Per Dot'), formatter(d.unitSizeUsed)]);
        }
        return tooltipHtml(rows, d.catLabel || '');
      },
    },
    xAxis: isHorizontal ? valAxis : catAxis,
    yAxis: isHorizontal ? catAxis : valAxis,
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
