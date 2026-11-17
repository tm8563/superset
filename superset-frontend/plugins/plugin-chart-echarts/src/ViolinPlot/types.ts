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

export type EchartsViolinPlotFormData = QueryFormData &
  LegendFormData & {
    groupby?: QueryFormColumn[];
    detailColumns?: QueryFormColumn[];
    metric?: QueryFormMetric;
    orientation: OrientationType;
    colorScheme?: string;
    violinWidthPct: number;
    violinOpacity: number;
    bandwidthFactor: number;
    showBoxOverlay: boolean;
    showMedianMarker: boolean;
    showMeanMarker: boolean;
    showOutliers: boolean;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation: number;
    yAxisTitle: string;
    yAxisTitleMargin: number;
  };

export const DEFAULT_VIOLIN_PLOT_FORM_DATA: Partial<EchartsViolinPlotFormData> =
  {
    ...DEFAULT_LEGEND_FORM_DATA,
    orientation: OrientationType.Vertical,
    violinWidthPct: 72,
    violinOpacity: 0.45,
    bandwidthFactor: 1.0,
    showBoxOverlay: true,
    showMedianMarker: true,
    showMeanMarker: true,
    showOutliers: true,
    xAxisLabelRotation: 0,
    yAxisTitle: '',
    yAxisTitleMargin: 15,
    legendOrientation: LegendOrientation.Top,
    legendType: LegendType.Scroll,
  };

export interface EchartsViolinPlotChartProps extends ChartProps {
  formData: EchartsViolinPlotFormData;
  queriesData: ChartDataResponseResult[];
}

export type ViolinPlotTransformedProps =
  CategoricalChartTransformedProps<EchartsViolinPlotFormData>;
