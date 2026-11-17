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

export type BumpRankOrder = 'desc' | 'asc';
export type BumpTieMethod = 'competition' | 'dense';

export type EchartsBumpFormData = QueryFormData &
  LegendFormData &
  TitleFormData & {
    xAxis?: QueryFormColumn;
    groupby?: QueryFormColumn[];
    metric?: QueryFormMetric;
    rankOrder?: BumpRankOrder;
    tieMethod?: BumpTieMethod;
    topN?: number | string;
    smoothCurves?: boolean;
    lineWidth?: number;
    markerSize?: number;
    showRankInMarker?: boolean;
    showEndLabels?: boolean;
    colorScheme?: string;
    yAxisFormat?: string;
    currencyFormat?: Currency;
    xAxisLabelRotation?: number;
  };

export const DEFAULT_BUMP_FORM_DATA: Partial<EchartsBumpFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  showLegend: true,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Scroll,
  groupby: [],
  rankOrder: 'desc',
  tieMethod: 'competition',
  topN: '',
  smoothCurves: true,
  lineWidth: 3,
  markerSize: 18,
  showRankInMarker: true,
  showEndLabels: true,
  yAxisFormat: 'SMART_NUMBER',
  xAxisLabelRotation: 0,
};

export interface EchartsBumpChartProps extends ChartProps {
  formData: EchartsBumpFormData;
  queriesData: ChartDataResponseResult[];
}

export type BumpTransformedProps =
  CategoricalChartTransformedProps<EchartsBumpFormData>;
