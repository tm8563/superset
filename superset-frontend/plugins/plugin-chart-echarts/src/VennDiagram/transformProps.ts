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
import {
  CategoricalColorNamespace,
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
} from '@superset-ui/core';
import { Refs } from '../types';
import { buildCurrencyAwareFormatter } from '../utils/categoricalChart';
import { solveVennData } from '../utils/statsMath';
import {
  DEFAULT_VENN_FORM_DATA,
  VennChartProps,
  VennSetNode,
  VennTransformedProps,
} from './types';

export default function transformProps(
  chartProps: VennChartProps,
): VennTransformedProps {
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
    entityColumn,
    metric,
    colorScheme,
    circleOpacity,
    showRegionValues,
    showSummaryTable,
    yAxisFormat,
    currencyFormat,
  } = {
    ...DEFAULT_VENN_FORM_DATA,
    ...formData,
  };

  const groupbyCols = ensureIsArray(groupby);
  const entityCols = ensureIsArray(entityColumn);
  const setCol = groupbyCols[0] ? getColumnLabel(groupbyCols[0]) : '';
  const entityCol = entityCols[0] ? getColumnLabel(entityCols[0]) : undefined;
  // In Entity Co-occurrence mode with no optional weighting metric, leave
  // metricCol blank so each distinct entity counts as 1 rather than MAX(__venn_count).
  const metricLabel = metric
    ? getMetricLabel(metric)
    : entityCol
      ? ''
      : '__venn_count';

  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);
  const colorFn = CategoricalColorNamespace.getScale(colorScheme);

  const solved = solveVennData(data, setCol, metricLabel, entityCol);
  const selectedSets = ensureIsArray(filterState?.selectedValues).map(String);

  const sets: VennSetNode[] = solved.sets.slice(0, 3).map(s => ({
    name: s.name,
    total: s.total,
    color: colorFn(s.name, formData.sliceId),
    selected: selectedSets.includes(s.name),
  }));

  return {
    width,
    height,
    refs,
    setColumn: setCol,
    metricLabel,
    sets,
    regions: solved.regions,
    jaccardPct: solved.jaccardPct,
    circleOpacity: circleOpacity ?? 0.42,
    showRegionValues: Boolean(showRegionValues),
    showSummaryTable: Boolean(showSummaryTable),
    formatter,
    selectedSets,
    emitCrossFilters,
    setDataMask,
  };
}
