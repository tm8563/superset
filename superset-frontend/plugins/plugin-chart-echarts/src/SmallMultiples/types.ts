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

export type SmallMultiplesSubChart = 'line' | 'smooth_line' | 'area' | 'bar';

export type SmallMultiplesFormData = QueryFormData & {
  groupby?: QueryFormColumn[];
  xAxis?: QueryFormColumn;
  seriesColumns?: QueryFormColumn[];
  metric?: QueryFormMetric;
  subChartType: SmallMultiplesSubChart;
  columnsCount: number;
  maxPanels: number;
  panelHeightPx: number;
  sharedYScale: boolean;
  showPanelSummary: boolean;
  colorScheme?: string;
  xAxisTimeFormat?: string;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_SMALL_MULTIPLES_FORM_DATA: Partial<SmallMultiplesFormData> =
  {
    subChartType: 'area',
    columnsCount: 3,
    maxPanels: 12,
    panelHeightPx: 185,
    sharedYScale: true,
    showPanelSummary: true,
  };

export interface SmallMultiplesChartProps extends ChartProps {
  formData: SmallMultiplesFormData;
  queriesData: ChartDataResponseResult[];
}

export interface SmallMultiplesSeriesLine {
  name: string;
  color: string;
  values: Array<number | null>;
}

export interface SmallMultiplesFacetPanel {
  key: string;
  label: string;
  total: number;
  maxVal: number;
  color: string;
  selected: boolean;
  filters: Record<string, string>;
  series: SmallMultiplesSeriesLine[];
}

export interface SmallMultiplesTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  metricLabel: string;
  groupbyColumns: string[];
  xLabels: string[];
  facets: SmallMultiplesFacetPanel[];
  globalMinY: number;
  globalMaxY: number;
  subChartType: SmallMultiplesSubChart;
  columnsCount: number;
  panelHeightPx: number;
  sharedYScale: boolean;
  showPanelSummary: boolean;
  hasMultiSeries: boolean;
  formatter: NumberFormatter | CurrencyFormatter;
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
