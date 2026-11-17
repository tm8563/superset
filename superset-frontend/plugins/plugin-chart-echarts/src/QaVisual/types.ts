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
  DataRecord,
  QueryFormData,
  SetDataMaskHook,
} from '@superset-ui/core';

export type QaVizType = 'bar' | 'line' | 'pie' | 'kpi' | 'table';

export interface QaApiResponse {
  dataset: string;
  question: string;
  starters?: string[];
  viz_hint?: QaVizType;
  planner?: string;
  interpreted?: {
    metric: string;
    groupby: string[];
    time_grain?: string | null;
    order_desc?: boolean;
    row_limit?: number;
  };
  colnames?: string[];
  data: DataRecord[];
}

export interface QaVisualFormData extends QueryFormData {
  defaultQuestion?: string;
  useAiPlanner: boolean;
  colorScheme?: string;
  yAxisFormat?: string;
  currencyFormat?: Currency;
}

export const DEFAULT_QA_VISUAL_FORM_DATA: Partial<QaVisualFormData> = {
  defaultQuestion: '',
  useAiPlanner: true,
};

export interface QaVisualChartProps extends ChartProps {
  formData: QaVisualFormData;
  queriesData: ChartDataResponseResult[];
}

export interface QaVisualTransformedProps {
  width: number;
  height: number;
  datasourceId: number | null;
  datasourceType: string;
  defaultQuestion: string;
  useAiPlanner: boolean;
  colorScheme?: string;
  formatter: (v: number) => string;
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
