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
  CurrencyFormatter,
  NumberFormatter,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';
import { Refs } from '../types';
import { VennRegion } from '../utils/statsMath';

export type VennFormData = QueryFormData & {
  groupby?: QueryFormColumn[];
  entityColumn?: QueryFormColumn[];
  metric?: QueryFormMetric;
  colorScheme?: string;
  circleOpacity: number;
  showRegionValues: boolean;
  showSummaryTable: boolean;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_VENN_FORM_DATA: Partial<VennFormData> = {
  circleOpacity: 0.42,
  showRegionValues: true,
  showSummaryTable: true,
};

export interface VennChartProps extends ChartProps {
  formData: VennFormData;
  queriesData: ChartDataResponseResult[];
}

export interface VennSetNode {
  name: string;
  total: number;
  color: string;
  selected: boolean;
}

export interface VennTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  setColumn: string;
  metricLabel: string;
  sets: VennSetNode[];
  regions: VennRegion[];
  jaccardPct: number | null;
  circleOpacity: number;
  showRegionValues: boolean;
  showSummaryTable: boolean;
  formatter: NumberFormatter | CurrencyFormatter;
  selectedSets: string[];
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
