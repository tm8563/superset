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
import { StreamBaselineMode } from '../utils/statsMath';

export type StreamSeriesOrder = 'query' | 'total_desc' | 'inside_out';

export type EchartsStreamgraphFormData = QueryFormData &
  LegendFormData & {
    xAxis?: QueryFormColumn;
    groupby?: QueryFormColumn[];
    metric?: QueryFormMetric;
    colorScheme?: string;
    baselineMode: StreamBaselineMode;
    seriesOrder: StreamSeriesOrder;
    topN: number;
    smoothness: number;
    fillOpacity: number;
    showSeriesLabels: boolean;
    xAxisTimeFormat?: string;
    xAxisLabelRotation: number;
    yAxisFormat?: string;
    currencyFormat?: Currency;
  };

export const DEFAULT_STREAMGRAPH_FORM_DATA: Partial<EchartsStreamgraphFormData> =
  {
    ...DEFAULT_LEGEND_FORM_DATA,
    baselineMode: 'wiggle',
    seriesOrder: 'inside_out',
    topN: 10,
    smoothness: 0.65,
    fillOpacity: 0.88,
    showSeriesLabels: true,
    xAxisLabelRotation: 0,
    showLegend: true,
    legendOrientation: LegendOrientation.Top,
    legendType: LegendType.Scroll,
  };

export interface EchartsStreamgraphChartProps extends ChartProps {
  formData: EchartsStreamgraphFormData;
  queriesData: ChartDataResponseResult[];
}

export type StreamgraphTransformedProps =
  CategoricalChartTransformedProps<EchartsStreamgraphFormData>;
