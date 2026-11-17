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
  getTimeFormatter,
} from '@superset-ui/core';
import { GenericDataType } from '@apache-superset/core/common';
import { Refs } from '../types';
import {
  buildCategoryKeys,
  buildCurrencyAwareFormatter,
  readFiniteNumber,
  resolveXAxisColumn,
} from '../utils/categoricalChart';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import {
  BarChartRaceChartProps,
  BarChartRaceTransformedProps,
  BarRaceEntityMeta,
  BarRaceFrame,
  DEFAULT_BAR_CHART_RACE_FORM_DATA,
} from './types';

export default function transformProps(
  chartProps: BarChartRaceChartProps,
): BarChartRaceTransformedProps {
  const {
    width,
    height,
    formData,
    rawFormData,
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
    colorScheme,
    topN,
    stepDurationMs,
    cumulativeMode,
    autoPlay,
    loopPlayback,
    showValues,
    showPeriodWatermark,
    xAxisTimeFormat,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_BAR_CHART_RACE_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const xAxisCol = resolveXAxisColumn(formData, rawFormData);
  const rawGroupbyCols = ensureIsArray(groupby);
  const effectiveXCol =
    xAxisCol ?? (rawGroupbyCols.length > 1 ? rawGroupbyCols[0] : undefined);
  const entityCols = xAxisCol
    ? rawGroupbyCols
    : rawGroupbyCols.length > 1
      ? rawGroupbyCols.slice(1)
      : rawGroupbyCols;

  const xLabelCol = effectiveXCol ? getColumnLabel(effectiveXCol) : '';
  const entityLabels = entityCols.map(getColumnLabel);
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const timeFormatter = getTimeFormatter(xAxisTimeFormat);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const formatXLabel = (datum: Record<string, unknown>): string => {
    if (!xLabelCol) return t('Current');
    const raw = datum[xLabelCol];
    if (raw === null || raw === undefined) return 'NULL';
    if (
      coltypeMapping[xLabelCol] === GenericDataType.Temporal ||
      (typeof raw === 'number' && raw > 1e11)
    ) {
      return timeFormatter.format(new Date(raw as string | number));
    }
    return String(raw);
  };

  const xOrder: string[] = [];
  const xSet = new Set<string>();
  const entityMap = new Map<
    string,
    { label: string; sampleDatum: DataRecord; byX: Map<string, number> }
  >();

  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null) return;
    const xLbl = formatXLabel(datum as Record<string, unknown>);
    if (!xSet.has(xLbl)) {
      xSet.add(xLbl);
      xOrder.push(xLbl);
    }
    const eLbl = entityLabels.length
      ? extractGroupbyLabel({ datum, groupby: entityLabels, coltypeMapping })
      : metricLabel || t('Item');
    let entry = entityMap.get(eLbl);
    if (!entry) {
      entry = {
        label: eLbl,
        sampleDatum: datum,
        byX: new Map<string, number>(),
      };
      entityMap.set(eLbl, entry);
    }
    entry.byX.set(xLbl, (entry.byX.get(xLbl) ?? 0) + val);
  });

  const repRows = Array.from(entityMap.values()).map(e => e.sampleDatum);
  const { categoryKeys } = buildCategoryKeys(
    repRows,
    entityCols,
    coltypeMapping,
    filterState,
  );

  const rawEntities = Array.from(entityMap.values()).map((e, idx) => {
    const filters: Record<string, string> = {};
    entityLabels.forEach(col => {
      filters[col] = String(e.sampleDatum[col] ?? '');
    });
    return {
      key: categoryKeys[idx] ?? e.label,
      label: e.label,
      color: colorFn(e.label, formData.sliceId),
      filters,
      byX: e.byX,
      firstVal: xOrder.length ? (e.byX.get(xOrder[0]) ?? 0) : 0,
    };
  });

  // Sort entities by first frame descending so paused Frame 0 always puts Rank #1 on top cleanly.
  rawEntities.sort((a, b) => b.firstVal - a.firstVal);

  const entities: BarRaceEntityMeta[] = rawEntities.map(e => ({
    key: e.key,
    label: e.label,
    color: e.color,
    filters: e.filters,
  }));

  const running = Array.from<number>({ length: entities.length }).fill(0);
  const frames: BarRaceFrame[] = xOrder.map(xl => {
    const values = rawEntities.map((e, i) => {
      const v = e.byX.get(xl) ?? 0;
      if (cumulativeMode) {
        running[i] += v;
        return running[i];
      }
      return v;
    });
    return { xLabel: xl, values };
  });

  return {
    width,
    height,
    refs,
    formData,
    metricLabel,
    groupbyColumns: entityLabels,
    entities,
    frames,
    topN: Math.max(3, topN ?? 10),
    stepDurationMs: Math.max(300, stepDurationMs ?? 1200),
    cumulativeMode: Boolean(cumulativeMode),
    autoPlay: Boolean(autoPlay),
    loopPlayback: Boolean(loopPlayback),
    showValues: Boolean(showValues),
    showPeriodWatermark: Boolean(showPeriodWatermark),
    selectedKeys: ensureIsArray(filterState?.selectedValues).map(String),
    formatter,
    emitCrossFilters,
    setDataMask,
  };
}
