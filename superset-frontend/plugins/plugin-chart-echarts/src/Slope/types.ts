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

export type SlopeComparisonMode = 'metrics' | 'dimension';
export type SlopeColorMode = 'direction' | 'category';
export type SlopeDeltaMode = 'both' | 'percent' | 'absolute';

export type EchartsSlopeFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    comparisonMode?: SlopeComparisonMode;
    groupby?: QueryFormColumn[];
    startMetric?: QueryFormMetric;
    endMetric?: QueryFormMetric;
    metric?: QueryFormMetric;
    periodColumn?: QueryFormColumn;
    startPeriodValue?: string;
    endPeriodValue?: string;
    startLabel?: string;
    endLabel?: string;
    slopeColorMode?: SlopeColorMode;
    colorScheme?: string;
    increaseColor?: RgbaColor;
    decreaseColor?: RgbaColor;
    flatColor?: RgbaColor;
    showValue?: boolean;
    showDelta?: boolean;
    deltaMode?: SlopeDeltaMode;
    lineWidth?: number;
    markerSize?: number;
    yAxisFormat?: string;
    currencyFormat?: Currency;
  };

export const DEFAULT_SLOPE_FORM_DATA: Partial<EchartsSlopeFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  showLegend: false,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Scroll,
  comparisonMode: 'metrics',
  groupby: [],
  slopeColorMode: 'direction',
  increaseColor: { r: 5, g: 150, b: 105, a: 1 },
  decreaseColor: { r: 220, g: 38, b: 38, a: 1 },
  flatColor: { r: 100, g: 116, b: 139, a: 1 },
  showValue: true,
  showDelta: true,
  deltaMode: 'both',
  lineWidth: 2.5,
  markerSize: 8,
  yAxisFormat: 'SMART_NUMBER',
};

export interface EchartsSlopeChartProps extends ChartProps {
  formData: EchartsSlopeFormData;
  queriesData: ChartDataResponseResult[];
}

export type SlopeTransformedProps =
  CategoricalChartTransformedProps<EchartsSlopeFormData>;
