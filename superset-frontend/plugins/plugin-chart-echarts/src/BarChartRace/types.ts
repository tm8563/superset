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

export type BarChartRaceFormData = QueryFormData & {
  xAxis?: QueryFormColumn;
  groupby?: QueryFormColumn[];
  metric?: QueryFormMetric;
  colorScheme?: string;
  topN: number;
  stepDurationMs: number;
  cumulativeMode: boolean;
  autoPlay: boolean;
  loopPlayback: boolean;
  showValues: boolean;
  showPeriodWatermark: boolean;
  xAxisTimeFormat?: string;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_BAR_CHART_RACE_FORM_DATA: Partial<BarChartRaceFormData> = {
  topN: 10,
  stepDurationMs: 1200,
  cumulativeMode: false,
  autoPlay: true,
  loopPlayback: true,
  showValues: true,
  showPeriodWatermark: true,
};

export interface BarRaceEntityMeta {
  key: string;
  label: string;
  color: string;
  filters: Record<string, string>;
}

export interface BarRaceFrame {
  xLabel: string;
  values: number[];
}

export interface BarChartRaceChartProps extends ChartProps {
  formData: BarChartRaceFormData;
  queriesData: ChartDataResponseResult[];
}

export interface BarChartRaceTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  formData: BarChartRaceFormData;
  metricLabel: string;
  groupbyColumns: string[];
  entities: BarRaceEntityMeta[];
  frames: BarRaceFrame[];
  topN: number;
  stepDurationMs: number;
  cumulativeMode: boolean;
  autoPlay: boolean;
  loopPlayback: boolean;
  showValues: boolean;
  showPeriodWatermark: boolean;
  selectedKeys: string[];
  formatter: NumberFormatter | CurrencyFormatter;
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
