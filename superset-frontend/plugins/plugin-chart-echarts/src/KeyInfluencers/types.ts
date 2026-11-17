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
  ChartDataResponseResult,
  ChartProps,
  Currency,
  DataRecord,
  FilterState,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';

export type InfluencerDirection = 'increase' | 'decrease';

export interface InfluencerItem {
  id: string;
  column: string;
  value: string;
  mean: number;
  rest_mean: number;
  delta: number;
  ratio: number;
  standardized_beta: number;
  impact_score: number;
  p_value: number | null;
  significant: boolean;
  count: number;
  share_pct: number;
}

export interface InfluencerBreakdownItem {
  value: string;
  mean: number;
  count: number;
  share_pct: number;
  delta_vs_rest: number;
  delta_vs_overall: number;
  p_value: number | null;
}

export interface SegmentItem {
  id: number;
  rank: number;
  rules: string[];
  mean: number;
  delta: number;
  ratio: number;
  count: number;
  share_pct: number;
}

export interface KeyInfluencersApiResponse {
  target_metric: string;
  direction: InfluencerDirection;
  sample_count: number;
  overall_mean: number;
  overall_std: number;
  r2_score: number;
  influencers: InfluencerItem[];
  segments: SegmentItem[];
  factor_breakdowns: Record<string, InfluencerBreakdownItem[]>;
}

export interface KeyInfluencersFormData extends QueryFormData {
  groupby?: QueryFormColumn[];
  metric?: QueryFormMetric;
  direction: InfluencerDirection;
  colorScheme?: string;
  yAxisFormat?: string;
  currencyFormat?: Currency;
}

export const DEFAULT_KEY_INFLUENCERS_FORM_DATA: Partial<KeyInfluencersFormData> =
  {
    direction: 'increase',
  };

export interface KeyInfluencersChartProps extends ChartProps {
  formData: KeyInfluencersFormData;
  queriesData: ChartDataResponseResult[];
}

export interface KeyInfluencersTransformedProps {
  width: number;
  height: number;
  data: DataRecord[];
  metricLabel: string;
  factorColumns: string[];
  initialDirection: InfluencerDirection;
  formatter: (v: number) => string;
  emitCrossFilters?: boolean;
  filterState?: FilterState;
  setDataMask: SetDataMaskHook;
}
