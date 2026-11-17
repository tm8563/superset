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
import { OrientationType } from '../Timeseries/types';
import {
  LegendFormData,
  LegendOrientation,
  LegendType,
  TitleFormData,
} from '../types';

export type EchartsCircleViewFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    groupby?: QueryFormColumn[];
    detailColumns?: QueryFormColumn[];
    metric?: QueryFormMetric;
    sizeMetric?: QueryFormMetric;
    orientation?: OrientationType;
    jitterAmount?: number;
    symbolSize?: number;
    opacity?: number;
    showMeanLine?: boolean;
    showMedianLine?: boolean;
    colorBy?: 'lane' | 'detail';
    colorScheme?: string;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation?: number;
    yAxisTitle?: string;
    yAxisTitleMargin?: string | number;
  };

export const DEFAULT_CIRCLE_VIEW_FORM_DATA: Partial<EchartsCircleViewFormData> =
  {
    ...DEFAULT_LEGEND_FORM_DATA,
    showLegend: true,
    legendOrientation: LegendOrientation.Top,
    legendType: LegendType.Scroll,
    groupby: [],
    detailColumns: [],
    orientation: OrientationType.Vertical,
    jitterAmount: 0.16,
    symbolSize: 11,
    opacity: 0.78,
    showMeanLine: false,
    showMedianLine: true,
    colorBy: 'lane',
    yAxisFormat: 'SMART_NUMBER',
    xAxisLabelRotation: 0,
    yAxisTitle: '',
    yAxisTitleMargin: 24,
  };

export interface EchartsCircleViewChartProps extends ChartProps {
  formData: EchartsCircleViewFormData;
  queriesData: ChartDataResponseResult[];
}

export type CircleViewTransformedProps =
  CategoricalChartTransformedProps<EchartsCircleViewFormData>;
