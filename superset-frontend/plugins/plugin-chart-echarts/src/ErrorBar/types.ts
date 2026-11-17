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
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
} from '@superset-ui/core';
import { CategoricalChartTransformedProps } from '../components/EchartsCategoricalChart';
import { DEFAULT_LEGEND_FORM_DATA } from '../constants';
import { OrientationType } from '../Timeseries/types';
import { LegendFormData, LegendOrientation, LegendType } from '../types';
import { ErrorBarStatMode } from '../utils/statsMath';

export type ErrorBarStyle = 'bar' | 'line' | 'point';
export type ErrorBarSortOrder = 'none' | 'desc' | 'asc';

export type EchartsErrorBarFormData = QueryFormData &
  LegendFormData & {
    groupby?: QueryFormColumn[];
    detailColumns?: QueryFormColumn[];
    metric?: QueryFormMetric;
    lowerMetric?: QueryFormMetric;
    upperMetric?: QueryFormMetric;
    errorMode: ErrorBarStatMode;
    chartStyle: ErrorBarStyle;
    orientation: OrientationType;
    sortOrder: ErrorBarSortOrder;
    colorScheme?: string;
    capWidth: number;
    whiskerWidth: number;
    showConfidenceBand: boolean;
    showValueLabels: boolean;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation: number;
    yAxisTitle: string;
    yAxisTitleMargin: number;
  };

export const DEFAULT_ERROR_BAR_FORM_DATA: Partial<EchartsErrorBarFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  errorMode: 'ci95',
  chartStyle: 'bar',
  orientation: OrientationType.Vertical,
  sortOrder: 'desc',
  capWidth: 14,
  whiskerWidth: 2,
  showConfidenceBand: true,
  showValueLabels: false,
  xAxisLabelRotation: 0,
  yAxisTitle: '',
  yAxisTitleMargin: 15,
  showLegend: true,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Scroll,
};

export interface EchartsErrorBarChartProps extends ChartProps {
  formData: EchartsErrorBarFormData;
  queriesData: ChartDataResponseResult[];
}

export type ErrorBarTransformedProps =
  CategoricalChartTransformedProps<EchartsErrorBarFormData>;
