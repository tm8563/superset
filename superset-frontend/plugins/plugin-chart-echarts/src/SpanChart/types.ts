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

export type SpanSortBy = 'spread_desc' | 'max_desc' | 'min_asc' | 'none';

export type EchartsSpanChartFormData = QueryFormData &
  LegendFormData & {
    groupby?: QueryFormColumn[];
    detailColumns?: QueryFormColumn[];
    metric?: QueryFormMetric;
    startMetric?: QueryFormMetric;
    endMetric?: QueryFormMetric;
    orientation: OrientationType;
    sortBy: SpanSortBy;
    colorScheme?: string;
    barThickness: number;
    showEndCaps: boolean;
    showMidpoint: boolean;
    showLabels: boolean;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation: number;
    yAxisTitle: string;
    yAxisTitleMargin: number;
  };

export const DEFAULT_SPAN_CHART_FORM_DATA: Partial<EchartsSpanChartFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  orientation: OrientationType.Horizontal,
  sortBy: 'spread_desc',
  barThickness: 16,
  showEndCaps: true,
  showMidpoint: true,
  showLabels: true,
  xAxisLabelRotation: 0,
  yAxisTitle: '',
  yAxisTitleMargin: 15,
  showLegend: false,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Scroll,
};

export interface EchartsSpanChartProps extends ChartProps {
  formData: EchartsSpanChartFormData;
  queriesData: ChartDataResponseResult[];
}

export type SpanChartTransformedProps =
  CategoricalChartTransformedProps<EchartsSpanChartFormData>;
