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
import { LegendFormData, LegendOrientation, LegendType } from '../types';

export type RibbonRankOrder = 'desc' | 'asc';

export type EchartsRibbonFormData = QueryFormData &
  LegendFormData & {
    xAxis?: QueryFormColumn;
    groupby?: QueryFormColumn[];
    metric?: QueryFormMetric;
    colorScheme?: string;
    rankOrder: RibbonRankOrder;
    normalizePercent: boolean;
    ribbonOpacity: number;
    columnWidthPct: number;
    topN: number;
    showValues: boolean;
    xAxisLabelRotation: number;
    yAxisFormat?: string;
    currencyFormat?: Currency;
  };

export const DEFAULT_RIBBON_FORM_DATA: Partial<EchartsRibbonFormData> = {
  ...DEFAULT_LEGEND_FORM_DATA,
  rankOrder: 'desc',
  normalizePercent: false,
  ribbonOpacity: 0.36,
  columnWidthPct: 48,
  topN: 10,
  showValues: false,
  xAxisLabelRotation: 0,
  legendOrientation: LegendOrientation.Top,
  legendType: LegendType.Scroll,
};

export interface EchartsRibbonChartProps extends ChartProps {
  formData: EchartsRibbonFormData;
  queriesData: ChartDataResponseResult[];
}

export type RibbonTransformedProps =
  CategoricalChartTransformedProps<EchartsRibbonFormData>;
