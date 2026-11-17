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
  RgbaColor,
} from '@superset-ui/core';
import type { CategoricalChartTransformedProps } from '../components/EchartsCategoricalChart';
import { DEFAULT_LEGEND_FORM_DATA } from '../constants';
import {
  LegendFormData,
  LegendOrientation,
  LegendType,
  TitleFormData,
} from '../types';

export type EchartsParetoFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    groupby?: QueryFormColumn[];
    metric?: QueryFormMetric;
    colorScheme?: string;
    colorByCategory?: boolean;
    showThresholdLine?: boolean;
    thresholdValue?: number | string;
    thresholdColor?: RgbaColor;
    showValue?: boolean;
    showCumulativeLabels?: boolean;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation?: number;
    yAxisTitle?: string;
    y2AxisTitle?: string;
    yAxisTitleMargin?: string | number;
    sortDesc?: boolean;
  };

export const DEFAULT_PARETO_FORM_DATA: Partial<EchartsParetoFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  showLegend: true,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Plain,
  groupby: [],
  colorByCategory: false,
  showThresholdLine: true,
  thresholdValue: 80,
  thresholdColor: { r: 220, g: 38, b: 38, a: 1 },
  showValue: false,
  showCumulativeLabels: false,
  yAxisFormat: 'SMART_NUMBER',
  xAxisLabelRotation: 0,
  yAxisTitle: '',
  y2AxisTitle: 'Cumulative %',
  yAxisTitleMargin: 28,
  sortDesc: true,
};

export interface EchartsParetoChartProps extends ChartProps {
  formData: EchartsParetoFormData;
  queriesData: ChartDataResponseResult[];
}

export type ParetoTransformedProps =
  CategoricalChartTransformedProps<EchartsParetoFormData>;
