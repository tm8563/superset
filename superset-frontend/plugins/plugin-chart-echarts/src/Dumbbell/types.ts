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
import type { SlopeComparisonMode } from '../Slope/types';
import { OrientationType } from '../Timeseries/types';
import {
  LegendFormData,
  LegendOrientation,
  LegendType,
  TitleFormData,
} from '../types';

export type DumbbellSortBy =
  | 'gap_desc'
  | 'gap_asc'
  | 'end_desc'
  | 'start_desc'
  | 'alpha_asc';

export type EchartsDumbbellFormData = QueryFormData &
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
    orientation?: OrientationType;
    sortBy?: DumbbellSortBy;
    startColor?: RgbaColor;
    endColor?: RgbaColor;
    increaseColor?: RgbaColor;
    decreaseColor?: RgbaColor;
    colorGapByDirection?: boolean;
    showDeltaLabel?: boolean;
    markerSize?: number;
    connectorWidth?: number;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation?: number;
    yAxisTitle?: string;
    yAxisTitleMargin?: string | number;
  };

export const DEFAULT_DUMBBELL_FORM_DATA: Partial<EchartsDumbbellFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  showLegend: true,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Plain,
  comparisonMode: 'metrics',
  groupby: [],
  orientation: OrientationType.Horizontal,
  sortBy: 'gap_desc',
  startColor: { r: 100, g: 116, b: 139, a: 1 },
  endColor: { r: 37, g: 99, b: 235, a: 1 },
  increaseColor: { r: 5, g: 150, b: 105, a: 1 },
  decreaseColor: { r: 220, g: 38, b: 38, a: 1 },
  colorGapByDirection: true,
  showDeltaLabel: true,
  markerSize: 12,
  connectorWidth: 4,
  yAxisFormat: 'SMART_NUMBER',
  xAxisLabelRotation: 0,
  yAxisTitle: '',
  yAxisTitleMargin: 24,
};

export interface EchartsDumbbellChartProps extends ChartProps {
  formData: EchartsDumbbellFormData;
  queriesData: ChartDataResponseResult[];
}

export type DumbbellTransformedProps =
  CategoricalChartTransformedProps<EchartsDumbbellFormData>;
