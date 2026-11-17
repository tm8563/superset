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

export type DotPlotMode = 'comparison' | 'unit_stack';

export type EchartsDotPlotFormData = QueryFormData &
  LegendFormData & {
    groupby?: QueryFormColumn[];
    seriesColumns?: QueryFormColumn[];
    metrics?: QueryFormMetric[];
    colorScheme?: string;
    dotPlotMode: DotPlotMode;
    orientation: OrientationType;
    dotSize: number;
    showStems: boolean;
    showMeanMarker: boolean;
    unitValue?: number;
    xAxisLabelRotation: number;
    yAxisFormat?: string;
    currencyFormat?: Currency;
  };

export const DEFAULT_DOT_PLOT_FORM_DATA: Partial<EchartsDotPlotFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  dotPlotMode: 'comparison',
  orientation: OrientationType.Vertical,
  dotSize: 12,
  showStems: true,
  showMeanMarker: false,
  xAxisLabelRotation: 0,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Scroll,
};

export interface EchartsDotPlotChartProps extends ChartProps {
  formData: EchartsDotPlotFormData;
  queriesData: ChartDataResponseResult[];
}

export type DotPlotTransformedProps =
  CategoricalChartTransformedProps<EchartsDotPlotFormData>;
