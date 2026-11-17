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

export type WaffleCellShape = 'rounded' | 'square' | 'circle';
export type WaffleFillDirection = 'bottom_up' | 'top_down';

export type WaffleFormData = QueryFormData & {
  groupby?: QueryFormColumn[];
  metric?: QueryFormMetric;
  goalMetric?: QueryFormMetric;
  goalValue: number;
  gridRows: number;
  gridCols: number;
  topN: number;
  cellShape: WaffleCellShape;
  fillDirection: WaffleFillDirection;
  colorScheme?: string;
  showLegend: boolean;
  showHeaderSummary: boolean;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_WAFFLE_FORM_DATA: Partial<WaffleFormData> = {
  goalValue: 100,
  gridRows: 10,
  gridCols: 10,
  topN: 8,
  cellShape: 'rounded',
  fillDirection: 'bottom_up',
  showLegend: true,
  showHeaderSummary: true,
};

export interface WaffleChartProps extends ChartProps {
  formData: WaffleFormData;
  queriesData: ChartDataResponseResult[];
}

export interface WaffleCategoryItem {
  key: string;
  label: string;
  value: number;
  pct: number;
  cells: number;
  color: string;
  selected: boolean;
  filters: Record<string, string>;
}

export interface WaffleCellData {
  index: number;
  row: number;
  col: number;
  categoryKey: string;
  label: string;
  color: string;
  value: number;
  pct: number;
  cells: number;
  selected: boolean;
  dimmed: boolean;
  isUnfilled?: boolean;
}

export interface WaffleTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  gridRows: number;
  gridCols: number;
  cellShape: WaffleCellShape;
  isGoalMode: boolean;
  goalPct: number;
  goalTotalValue: number;
  goalTargetValue: number;
  metricLabel: string;
  groupbyColumns: string[];
  categories: WaffleCategoryItem[];
  cells: WaffleCellData[];
  showLegend: boolean;
  showHeaderSummary: boolean;
  formatter: NumberFormatter | CurrencyFormatter;
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
