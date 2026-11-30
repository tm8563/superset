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

export type ComboSeriesType =
  | 'bar'
  | 'line'
  | 'smooth_line'
  | 'area'
  | 'step'
  | 'scatter';

export type ComboSortBy =
  | 'y1_desc'
  | 'y1_asc'
  | 'y2_desc'
  | 'y2_asc'
  | 'alpha_asc'
  | 'alpha_desc';

export type EchartsDualAxisComboFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    xAxis?: QueryFormColumn;
    metrics?: QueryFormMetric[];
    y2Metrics?: QueryFormMetric[];
    groupby?: QueryFormColumn[];
    sortBy?: ComboSortBy;
    y1SeriesType?: ComboSeriesType;
    y2SeriesType?: ComboSeriesType;
    y1Stack?: boolean;
    y2Stack?: boolean;
    y1ShowValue?: boolean;
    y2ShowValue?: boolean;
    y1Format?: string;
    y2Format?: string;
    currencyFormat?: Currency;
    y1Bounds?: [number | null, number | null];
    y2Bounds?: [number | null, number | null];
    y1AxisTitle?: string;
    y2AxisTitle?: string;
    y1LogAxis?: boolean;
    y2LogAxis?: boolean;
    alignYAxesZero?: boolean;
    colorScheme?: string;
    xAxisLabelRotation?: number;
    zoomable?: boolean;
    referenceLines?: string[];
    referenceLineConstants?: string;
    referenceLineScope?: 'all' | 'series';
    referenceLineLabels?: boolean;
    referenceBand?: 'none' | 'min_max' | 'iqr' | 'stdev' | 'custom';
    referenceBandBounds?: [number | null, number | null];
    showTrendLine?: boolean;
    trendLineModel?:
      | 'linear'
      | 'logarithmic'
      | 'exponential'
      | 'moving_average';
    trendLineWindow?: number;
  };

export const DEFAULT_DUAL_AXIS_COMBO_FORM_DATA: Partial<EchartsDualAxisComboFormData> =
  {
    ...DEFAULT_LEGEND_FORM_DATA,
    showLegend: true,
    legendOrientation: LegendOrientation.Top,
    legendType: LegendType.Plain,
    groupby: [],
    metrics: [],
    y2Metrics: [],
    sortBy: 'y1_desc',
    y1SeriesType: 'bar',
    y2SeriesType: 'line',
    y1Stack: false,
    y2Stack: false,
    y1ShowValue: false,
    y2ShowValue: false,
    y1Format: 'SMART_NUMBER',
    y2Format: 'SMART_NUMBER',
    y1Bounds: [null, null],
    y2Bounds: [null, null],
    y1AxisTitle: '',
    y2AxisTitle: '',
    y1LogAxis: false,
    y2LogAxis: false,
    alignYAxesZero: false,
    xAxisLabelRotation: 0,
    zoomable: false,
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

export interface EchartsDualAxisComboChartProps extends ChartProps {
  formData: EchartsDualAxisComboFormData;
  queriesData: ChartDataResponseResult[];
}

export type DualAxisComboTransformedProps =
  CategoricalChartTransformedProps<EchartsDualAxisComboFormData>;
