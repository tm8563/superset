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
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
} from '@superset-ui/core';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  readFiniteNumber,
} from '../utils/categoricalChart';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import { computeWaffleAllocation } from '../utils/statsMath';
import {
  DEFAULT_WAFFLE_FORM_DATA,
  WaffleCategoryItem,
  WaffleCellData,
  WaffleChartProps,
  WaffleTransformedProps,
} from './types';

export default function transformProps(
  chartProps: WaffleChartProps,
): WaffleTransformedProps {
  const {
    width,
    height,
    formData,
    queriesData,
    hooks,
    filterState,
    emitCrossFilters,
  } = chartProps;
  const refs: Refs = {};
  const { data = [] } = queriesData[0] ?? {};
  const { setDataMask = () => {} } = hooks;

  const {
    groupby,
    metric,
    goalMetric,
    goalValue,
    gridRows,
    gridCols,
    topN,
    cellShape,
    fillDirection,
    colorScheme,
    showLegend,
    showHeaderSummary,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_WAFFLE_FORM_DATA,
    ...formData,
  };

  const rows = Math.max(4, Math.min(25, Math.round(gridRows ?? 10)));
  const cols = Math.max(4, Math.min(25, Math.round(gridCols ?? 10)));
  const totalCells = rows * cols;
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const goalMetricLabel = goalMetric ? getMetricLabel(goalMetric) : '';
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const groupbyCols = ensureIsArray(groupby);
  const groupbyLabels = groupbyCols.map(getColumnLabel);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const isGoalMode = groupbyLabels.length === 0;
  const selectedKeys = new Set(ensureIsArray(filterState?.selectedValues));

  if (isGoalMode) {
    const achieved = data.reduce((acc, d) => {
      const v = metricLabel ? readFiniteNumber(d[metricLabel]) : null;
      return acc + (v !== null ? Math.max(0, v) : 0);
    }, 0);
    const dynamicGoal = goalMetricLabel
      ? data.reduce((acc, d) => {
          const v = readFiniteNumber(d[goalMetricLabel]);
          return acc + (v !== null ? Math.max(0, v) : 0);
        }, 0)
      : 0;
    const parsedStaticGoal = Number(goalValue);
    const target =
      dynamicGoal > 0
        ? dynamicGoal
        : Number.isFinite(parsedStaticGoal) && parsedStaticGoal > 0
          ? parsedStaticGoal
          : Math.max(100, achieved || 100);
    const pct = Math.min(100, Math.max(0, (achieved / target) * 100));
    const filledCells = Math.min(
      totalCells,
      Math.max(0, Math.round((pct / 100) * totalCells)),
    );
    const mainColor = colorFn(metricLabel || 'Progress', formData.sliceId);
    const cells: WaffleCellData[] = [];

    for (let idx = 0; idx < totalCells; idx += 1) {
      const r =
        fillDirection === 'bottom_up'
          ? rows - 1 - Math.floor(idx / cols)
          : Math.floor(idx / cols);
      const c = idx % cols;
      const isFilled = idx < filledCells;
      cells.push({
        index: idx,
        row: r,
        col: c,
        categoryKey: isFilled ? '__filled' : '__remaining',
        label: isFilled ? metricLabel || t('Achieved') : t('Remaining'),
        color: mainColor,
        value: isFilled ? achieved : Math.max(0, target - achieved),
        pct: isFilled ? pct : Math.max(0, 100 - pct),
        cells: isFilled ? filledCells : totalCells - filledCells,
        selected: false,
        dimmed: false,
        isUnfilled: !isFilled,
      });
    }

    return {
      width,
      height,
      refs,
      gridRows: rows,
      gridCols: cols,
      cellShape: cellShape ?? 'rounded',
      isGoalMode: true,
      goalPct: pct,
      goalTotalValue: achieved,
      goalTargetValue: target,
      metricLabel,
      groupbyColumns: [],
      categories: [
        {
          key: '__filled',
          label: metricLabel || t('Achieved'),
          value: achieved,
          pct,
          cells: filledCells,
          color: mainColor,
          selected: false,
          filters: {},
        },
      ],
      cells,
      showLegend: Boolean(showLegend),
      showHeaderSummary: Boolean(showHeaderSummary),
      formatter,
      emitCrossFilters: false,
      setDataMask,
    };
  }

  const aggMap = new Map<
    string,
    { label: string; sampleDatum: DataRecord; value: number }
  >();
  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null || val <= 0) return;
    const catLabel = extractGroupbyLabel({
      datum,
      groupby: groupbyLabels,
      coltypeMapping,
    });
    const ex = aggMap.get(catLabel);
    if (ex) {
      ex.value += val;
    } else {
      aggMap.set(catLabel, {
        label: catLabel,
        sampleDatum: datum,
        value: val,
      });
    }
  });

  const sortedRaw = Array.from(aggMap.values()).sort(
    (a, b) => b.value - a.value,
  );
  const maxCats = Math.max(2, topN ?? 8);
  const kept = sortedRaw.slice(0, maxCats);
  const tail = sortedRaw.slice(maxCats);
  const otherTotal = tail.reduce((acc, tItem) => acc + tItem.value, 0);

  const sampleRows = kept.map(k => k.sampleDatum);
  const { categoryKeys } = buildCategoryKeys(
    sampleRows,
    groupbyCols,
    coltypeMapping,
    filterState,
  );

  const itemsForAlloc: Array<{
    key: string;
    label: string;
    value: number;
    filters: Record<string, string>;
    isOther?: boolean;
  }> = kept.map((k, idx) => {
    const filters: Record<string, string> = {};
    groupbyLabels.forEach(col => {
      filters[col] = String(k.sampleDatum[col] ?? '');
    });
    return {
      key: categoryKeys[idx] ?? k.label,
      label: k.label,
      value: k.value,
      filters,
    };
  });

  if (otherTotal > 0) {
    itemsForAlloc.push({
      key: '__other',
      label: t('Other'),
      value: otherTotal,
      filters: {},
      isOther: true,
    });
  }

  const allocated = computeWaffleAllocation(itemsForAlloc, totalCells);
  const itemMetaByKey = new Map(itemsForAlloc.map(i => [i.key, i]));

  const categories: WaffleCategoryItem[] = allocated.map(alloc => {
    const meta = itemMetaByKey.get(alloc.key);
    const color =
      alloc.key === '__other'
        ? '#9ca3af'
        : colorFn(alloc.label, formData.sliceId);
    return {
      key: alloc.key,
      label: alloc.label,
      value: alloc.value,
      pct: alloc.pct,
      cells: alloc.cells,
      color,
      selected: selectedKeys.has(alloc.key),
      filters: meta?.filters ?? {},
    };
  });

  const hasSelection = selectedKeys.size > 0;
  const flatCategories: WaffleCategoryItem[] = [];
  categories.forEach(cat => {
    for (let c = 0; c < cat.cells; c += 1) {
      flatCategories.push(cat);
    }
  });

  const cells: WaffleCellData[] = [];
  for (let idx = 0; idx < totalCells; idx += 1) {
    const cat = flatCategories[idx];
    const r =
      fillDirection === 'bottom_up'
        ? rows - 1 - Math.floor(idx / cols)
        : Math.floor(idx / cols);
    const c = idx % cols;
    if (!cat) {
      cells.push({
        index: idx,
        row: r,
        col: c,
        categoryKey: '__empty',
        label: '',
        color: '#e5e7eb',
        value: 0,
        pct: 0,
        cells: 0,
        selected: false,
        dimmed: false,
        isUnfilled: true,
      });
    } else {
      cells.push({
        index: idx,
        row: r,
        col: c,
        categoryKey: cat.key,
        label: cat.label,
        color: cat.color,
        value: cat.value,
        pct: cat.pct,
        cells: cat.cells,
        selected: cat.selected,
        dimmed: hasSelection && !cat.selected,
      });
    }
  }

  return {
    width,
    height,
    refs,
    gridRows: rows,
    gridCols: cols,
    cellShape: cellShape ?? 'rounded',
    isGoalMode: false,
    goalPct: 100,
    goalTotalValue: categories.reduce((a, b) => a + b.value, 0),
    goalTargetValue: 100,
    metricLabel,
    groupbyColumns: groupbyLabels,
    categories,
    cells,
    showLegend: Boolean(showLegend),
    showHeaderSummary: Boolean(showHeaderSummary),
    formatter,
    emitCrossFilters,
    setDataMask,
  };
}
