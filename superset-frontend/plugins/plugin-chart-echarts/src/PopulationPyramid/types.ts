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

export type PyramidDataMode = 'dimension' | 'metrics';

export type EchartsPopulationPyramidFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    dataMode?: PyramidDataMode;
    groupby?: QueryFormColumn[];
    metric?: QueryFormMetric;
    splitColumn?: QueryFormColumn;
    leftGroupValue?: string;
    rightGroupValue?: string;
    leftMetric?: QueryFormMetric;
    rightMetric?: QueryFormMetric;
    leftLabel?: string;
    rightLabel?: string;
    leftColor?: RgbaColor;
    rightColor?: RgbaColor;
    displayAsPercentage?: boolean;
    symmetricBounds?: boolean;
    invertAxis?: boolean;
    showValue?: boolean;
    xAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabel?: string;
    yAxisLabel?: string;
    xAxisTitleMargin?: string | number;
    yAxisTitleMargin?: string | number;
  };

export const DEFAULT_PYRAMID_FORM_DATA: Partial<EchartsPopulationPyramidFormData> =
  {
    ...DEFAULT_LEGEND_FORM_DATA,
    showLegend: true,
    legendOrientation: LegendOrientation.Top,
    legendType: LegendType.Plain,
    dataMode: 'dimension',
    groupby: [],
    leftColor: { r: 37, g: 99, b: 235, a: 1 },
    rightColor: { r: 225, g: 29, b: 72, a: 1 },
    displayAsPercentage: false,
    symmetricBounds: true,
    invertAxis: false,
    showValue: false,
    xAxisFormat: 'SMART_NUMBER',
    xAxisLabel: '',
    yAxisLabel: '',
    xAxisTitleMargin: 24,
    yAxisTitleMargin: 24,
  };

export interface EchartsPopulationPyramidChartProps extends ChartProps {
  formData: EchartsPopulationPyramidFormData;
  queriesData: ChartDataResponseResult[];
}

export type PopulationPyramidTransformedProps =
  CategoricalChartTransformedProps<EchartsPopulationPyramidFormData>;
