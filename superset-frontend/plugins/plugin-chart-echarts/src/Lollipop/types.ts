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
import type { CategoricalChartTransformedProps } from '../components/EchartsCategoricalChart';
import { DEFAULT_LEGEND_FORM_DATA } from '../constants';
import {
  LegendFormData,
  LegendOrientation,
  LegendType,
  TitleFormData,
} from '../types';
import { OrientationType } from '../Timeseries/types';

export type LollipopSortBy =
  | 'value_desc'
  | 'value_asc'
  | 'alpha_asc'
  | 'alpha_desc';

export type EchartsLollipopFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    groupby?: QueryFormColumn[];
    metric?: QueryFormMetric;
    sizeMetric?: QueryFormMetric;
    orientation?: OrientationType;
    sortBy?: LollipopSortBy;
    stemWidth?: number;
    headSize?: number;
    colorScheme?: string;
    colorByCategory?: boolean;
    showValue?: boolean;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation?: number;
    yAxisTitle?: string;
    yAxisTitleMargin?: string | number;
    referenceLines?: string[];
    referenceLineConstants?: string;
    referenceLineScope?: 'all' | 'series';
    referenceLineLabels?: boolean;
    showTrendLine?: boolean;
    referenceBand?: 'none' | 'min_max' | 'iqr' | 'stdev' | 'custom';
    referenceBandBounds?: [number | null, number | null];
    trendLineModel?:
      | 'linear'
      | 'logarithmic'
      | 'exponential'
      | 'moving_average';
    trendLineWindow?: number;
  };

export const DEFAULT_LOLLIPOP_FORM_DATA: Partial<EchartsLollipopFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  showLegend: false,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Plain,
  groupby: [],
  orientation: OrientationType.Horizontal,
  sortBy: 'value_desc',
  stemWidth: 2.5,
  headSize: 13,
  colorByCategory: false,
  showValue: false,
  yAxisFormat: 'SMART_NUMBER',
  xAxisLabelRotation: 0,
  yAxisTitle: '',
  yAxisTitleMargin: 24,
  referenceLines: [],
  referenceLineConstants: '',
  referenceLineScope: 'all',
  referenceLineLabels: true,
  referenceBand: 'none',
  referenceBandBounds: [null, null],
  showTrendLine: false,
  trendLineModel: 'linear',
  trendLineWindow: 3,
};

export interface EchartsLollipopChartProps extends ChartProps {
  formData: EchartsLollipopFormData;
  queriesData: ChartDataResponseResult[];
}

export type LollipopTransformedProps =
  CategoricalChartTransformedProps<EchartsLollipopFormData>;
