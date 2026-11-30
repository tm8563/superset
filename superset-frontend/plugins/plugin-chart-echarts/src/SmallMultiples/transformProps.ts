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
  DEFAULT_SMALL_MULTIPLES_FORM_DATA,
  SmallMultiplesChartProps,
  SmallMultiplesFacetPanel,
  SmallMultiplesTransformedProps,
} from './types';

export default function transformProps(
  chartProps: SmallMultiplesChartProps,
): SmallMultiplesTransformedProps {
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
    seriesColumns,
    metric,
    subChartType,
    columnsCount,
    maxPanels,
    panelHeightPx,
    sharedYScale,
    showPanelSummary,
    colorScheme,
    xAxisTimeFormat,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_SMALL_MULTIPLES_FORM_DATA,
    ...formData,
  };

  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const rawXCol = resolveXAxisColumn(formData, rawFormData);
  const rawGroupbyCols = ensureIsArray(groupby);
  const facetCols =
    rawXCol || rawGroupbyCols.length <= 1
      ? rawGroupbyCols
      : [rawGroupbyCols[0]];
  const effectiveXCol =
    rawXCol ?? (rawGroupbyCols.length > 1 ? rawGroupbyCols[1] : undefined);
  const subSeriesCols = ensureIsArray(seriesColumns);

  const facetLabels = facetCols.map(getColumnLabel);
  const xColLabel = effectiveXCol ? getColumnLabel(effectiveXCol) : '';
  const subSeriesLabels = subSeriesCols.map(getColumnLabel);
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const timeFormatter = getTimeFormatter(xAxisTimeFormat);
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const formatXLabel = (datum: Record<string, unknown>): string => {
    if (!xColLabel) return metricLabel || t('Total');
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
  const xSet = new Set<string>();
  const subSeriesNames: string[] = [];
  const subSet = new Set<string>();

  const facetMap = new Map<
    string,
    {
      label: string;
      sampleDatum: DataRecord;
      total: number;
      bySubSeries: Map<string, Map<string, number>>;
    }
  >();

  data.forEach(datum => {
    const val = metricLabel ? readFiniteNumber(datum[metricLabel]) : null;
    if (val === null) return;
    const xl = formatXLabel(datum as Record<string, unknown>);
    if (!xSet.has(xl)) {
      xSet.add(xl);
      xLabels.push(xl);
    }
    const fl = facetLabels.length
      ? extractGroupbyLabel({ datum, groupby: facetLabels, coltypeMapping })
      : t('All');
    const sl = subSeriesLabels.length
      ? extractGroupbyLabel({ datum, groupby: subSeriesLabels, coltypeMapping })
      : metricLabel || t('Value');
    if (!subSet.has(sl)) {
      subSet.add(sl);
      subSeriesNames.push(sl);
    }

    let facet = facetMap.get(fl);
    if (!facet) {
      facet = {
        label: fl,
        sampleDatum: datum,
        total: 0,
        bySubSeries: new Map(),
      };
      facetMap.set(fl, facet);
    }
    facet.total += val;
    let xMap = facet.bySubSeries.get(sl);
    if (!xMap) {
      xMap = new Map<string, number>();
      facet.bySubSeries.set(sl, xMap);
    }
    xMap.set(xl, (xMap.get(xl) ?? 0) + val);
  });

  const sortedRaw = Array.from(facetMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, Math.max(2, maxPanels ?? 12));

  const sampleRows = sortedRaw.map(f => f.sampleDatum);
  const { categoryKeys } = buildCategoryKeys(
    sampleRows,
    facetCols,
    coltypeMapping,
    filterState,
  );
  const selectedKeys = new Set(
    ensureIsArray(filterState?.selectedValues).map(String),
  );
  const hasMultiSeries = subSeriesNames.length > 1;

  let globalMinY = Infinity;
  let globalMaxY = -Infinity;

  const facets: SmallMultiplesFacetPanel[] = sortedRaw.map((f, idx) => {
    const key = categoryKeys[idx] ?? f.label;
    const filters: Record<string, string> = {};
    facetLabels.forEach(col => {
      filters[col] = String(f.sampleDatum[col] ?? '');
    });
    const facetColor = colorFn(f.label, formData.sliceId);
    let panelMax = -Infinity;

    const series = subSeriesNames.map(sName => {
      const xMap = f.bySubSeries.get(sName);
      const values = xLabels.map(xl => {
        const v = xMap?.get(xl);
        if (v !== undefined) {
          globalMinY = Math.min(globalMinY, v);
          globalMaxY = Math.max(globalMaxY, v);
          panelMax = Math.max(panelMax, v);
          return v;
        }
        return null;
      });
      return {
        name: sName,
        color: hasMultiSeries ? colorFn(sName, formData.sliceId) : facetColor,
        values,
      };
    });

    return {
      key,
      label: f.label,
      total: f.total,
      maxVal: Number.isFinite(panelMax) ? panelMax : 0,
      color: facetColor,
      selected: selectedKeys.has(key),
      filters,
      series,
    };
  });

  if (globalMinY > 0 && (subChartType === 'bar' || subChartType === 'area')) {
    globalMinY = 0;
  }

  return {
    width,
    height,
    refs,
    metricLabel,
    groupbyColumns: facetLabels,
    xLabels,
    facets,
    globalMinY: Number.isFinite(globalMinY) ? globalMinY : 0,
    globalMaxY: Number.isFinite(globalMaxY) ? globalMaxY : 1,
    subChartType: subChartType ?? 'area',
    columnsCount: Math.max(1, Math.min(4, columnsCount ?? 3)),
    panelHeightPx: Math.max(120, panelHeightPx ?? 185),
    sharedYScale: Boolean(sharedYScale),
    showPanelSummary: Boolean(showPanelSummary),
    hasMultiSeries,
    formatter,
    emitCrossFilters,
    setDataMask,
  };
}
