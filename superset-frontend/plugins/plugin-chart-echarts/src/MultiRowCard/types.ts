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
  FilterState,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';

export type MultiRowCardLayout = 'row' | 'column';

export interface MultiRowMetricCell {
  metric: string;
  rawValue: number | null;
  formattedValue: string;
  deltaPct: number | null;
}

export interface MultiRowCardItem {
  key: string;
  title: string;
  color: string;
  selected: boolean;
  dimmed: boolean;
  filters: Record<string, string>;
  metrics: MultiRowMetricCell[];
}

export type MultiRowCardFormData = QueryFormData & {
  groupby?: QueryFormColumn[];
  metrics?: QueryFormMetric[];
  colorScheme?: string;
  cardLayout: MultiRowCardLayout;
  cardsPerRow: number;
  showAccentBar: boolean;
  showDeltaVsMean: boolean;
  compactDensity: boolean;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_MULTI_ROW_CARD_FORM_DATA: Partial<MultiRowCardFormData> = {
  cardLayout: 'row',
  cardsPerRow: 2,
  showAccentBar: true,
  showDeltaVsMean: false,
  compactDensity: false,
};

export interface MultiRowCardChartProps extends ChartProps {
  formData: MultiRowCardFormData;
  queriesData: ChartDataResponseResult[];
}

export interface MultiRowCardTransformedProps {
  width: number;
  height: number;
  cards: MultiRowCardItem[];
  groupbyColumns: string[];
  cardLayout: MultiRowCardLayout;
  cardsPerRow: number;
  showAccentBar: boolean;
  showDeltaVsMean: boolean;
  compactDensity: boolean;
  emitCrossFilters?: boolean;
  filterState?: FilterState;
  setDataMask: SetDataMaskHook;
}
