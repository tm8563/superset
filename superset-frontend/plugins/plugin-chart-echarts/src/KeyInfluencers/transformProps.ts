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
  DEFAULT_KEY_INFLUENCERS_FORM_DATA,
  KeyInfluencersChartProps,
  KeyInfluencersTransformedProps,
} from './types';

export default function transformProps(
  chartProps: KeyInfluencersChartProps,
): KeyInfluencersTransformedProps {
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

  const { groupby, metric, direction, yAxisFormat, currencyFormat } = {
    ...DEFAULT_KEY_INFLUENCERS_FORM_DATA,
    ...formData,
  };

  const factorColumns = ensureIsArray(groupby).map(getColumnLabel);
  const metricLabel = metric ? getMetricLabel(metric) : '';
  const formatter = buildCurrencyAwareFormatter(yAxisFormat, currencyFormat);

  return {
    width,
    height,
    data,
    metricLabel,
    factorColumns,
    initialDirection: direction === 'decrease' ? 'decrease' : 'increase',
    formatter,
    emitCrossFilters,
    filterState,
    setDataMask,
  };
}
