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
} from '@superset-ui/core';
import {
  buildCurrencyAwareFormatter,
  readFiniteNumber,
} from '../utils/categoricalChart';
import { extractGroupbyLabel, getColtypesMapping } from '../utils/series';
import {
  DEFAULT_MULTI_ROW_CARD_FORM_DATA,
  MultiRowCardChartProps,
  MultiRowCardItem,
  MultiRowCardTransformedProps,
} from './types';

export default function transformProps(
  chartProps: MultiRowCardChartProps,
): MultiRowCardTransformedProps {
  const {
    width,
    height,
    formData,
    queriesData,
    hooks,
    filterState,
    emitCrossFilters,
  } = chartProps;
  const { data = [] } = queriesData[0] ?? {};
  const { setDataMask = () => {} } = hooks;

  const {
    groupby,
    metrics,
    colorScheme,
    cardLayout,
    cardsPerRow,
    showAccentBar,
    showDeltaVsMean,
    compactDensity,
    yAxisFormat,
    currencyFormat,
  } = { ...DEFAULT_MULTI_ROW_CARD_FORM_DATA, ...formData };

  const groupbyColumns = ensureIsArray(groupby).map(getColumnLabel);
  const metricLabels = ensureIsArray(metrics).map(getMetricLabel);
  const coltypeMapping = getColtypesMapping(queriesData[0] ?? {});
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorScale = CategoricalColorNamespace.getScale(colorScheme);
  const selectedKeys = ensureIsArray(
    filterState?.selectedValues as string[] | undefined,
  );

  // Compute metric averages across rows when grouped so each card can display % delta vs avg
  const metricMeans = new Map<string, number>();
  metricLabels.forEach(m => {
    const vals = data
      .map(row => readFiniteNumber(row[m]))
      .filter((v): v is number => v !== null);
    if (vals.length > 0) {
      metricMeans.set(m, vals.reduce((a, b) => a + b, 0) / vals.length);
    }
  });

  let cards: MultiRowCardItem[] = [];

  if (groupbyColumns.length === 0) {
    // Overall Multi-Metric KPI mode: render one accent card per metric cleanly side-by-side
    const row = data[0] ?? {};
    cards = metricLabels.map(m => {
      const raw = readFiniteNumber(row[m]) ?? null;
      return {
        key: m,
        title: m,
        color: colorScale(m),
        selected: false,
        dimmed: false,
        filters: {},
        metrics: [
          {
            metric: m,
            rawValue: raw,
            formattedValue: raw !== null ? formatter(raw) : '—',
            deltaPct: null,
          },
        ],
      };
    });
  } else {
    cards = data.map((datum, idx) => {
      const title = extractGroupbyLabel({
        datum,
        groupby: groupbyColumns,
        coltypeMapping,
      });
      const filters: Record<string, string> = {};
      groupbyColumns.forEach(col => {
        filters[col] = Object.hasOwn(datum, col)
          ? String(datum[col] ?? '')
          : '';
      });
      const key = `${title}__${JSON.stringify(groupbyColumns.map(c => filters[c]))}`;
      const selected = selectedKeys.includes(key);
      const dimmed = selectedKeys.length > 0 && !selected;

      const rowMetrics = metricLabels.map(m => {
        const raw = readFiniteNumber(datum[m]) ?? null;
        const mean = metricMeans.get(m);
        const deltaPct =
          raw !== null && mean !== undefined && Math.abs(mean) > 1e-9
            ? ((raw - mean) / Math.abs(mean)) * 100
            : null;
        return {
          metric: m,
          rawValue: raw,
          formattedValue: raw !== null ? formatter(raw) : '—',
          deltaPct,
        };
      });

      return {
        key: key || String(idx),
        title: title || t('Total'),
        color: colorScale(title || String(idx)),
        selected,
        dimmed,
        filters,
        metrics: rowMetrics,
      };
    });
  }

  return {
    width,
    height,
    cards,
    groupbyColumns,
    cardLayout: cardLayout ?? 'row',
    cardsPerRow: Math.max(1, Math.min(4, cardsPerRow ?? 2)),
    showAccentBar: showAccentBar ?? true,
    showDeltaVsMean: showDeltaVsMean ?? false,
    compactDensity: compactDensity ?? false,
    emitCrossFilters,
    filterState,
    setDataMask,
  };
}
