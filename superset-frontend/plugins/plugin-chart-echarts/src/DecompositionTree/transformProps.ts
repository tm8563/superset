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
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
} from '@superset-ui/core';
import { buildCurrencyAwareFormatter } from '../utils/categoricalChart';
import {
  DecompositionTreeChartProps,
  DecompositionTreeTransformedProps,
  DEFAULT_DECOMPOSITION_TREE_FORM_DATA,
} from './types';

export default function transformProps(
  chartProps: DecompositionTreeChartProps,
): DecompositionTreeTransformedProps {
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
    metric,
    topPerLevel,
    defaultLevels,
    autoAiMode,
    yAxisFormat,
    currencyFormat,
  } = { ...DEFAULT_DECOMPOSITION_TREE_FORM_DATA, ...formData };

  const explainByColumns = ensureIsArray(groupby).map(getColumnLabel);
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);

  return {
    width,
    height,
    data,
    metricLabel,
    explainByColumns,
    topPerLevel: Math.max(3, Math.min(20, topPerLevel ?? 8)),
    defaultLevels: Math.max(0, Math.min(4, defaultLevels ?? 2)),
    autoAiMode: autoAiMode === 'low' ? 'low' : 'high',
    formatter,
    emitCrossFilters,
    filterState,
    setDataMask,
  };
}
