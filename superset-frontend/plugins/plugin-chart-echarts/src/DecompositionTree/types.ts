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
  FilterState,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';

export type TreeSplitMode = 'manual' | 'ai_high' | 'ai_low';

export interface TreeLevelSpec {
  column: string;
  splitMode: TreeSplitMode;
}

export interface TreeNodeItem {
  value: string;
  valueKey: string;
  sum: number;
  count: number;
  pctOfParent: number;
  pctOfRoot: number;
  selected: boolean;
  isOther?: boolean;
}

export interface DecompositionTreeFormData extends QueryFormData {
  groupby?: QueryFormColumn[];
  metric?: QueryFormMetric;
  colorScheme?: string;
  topPerLevel: number;
  defaultLevels: number;
  autoAiMode: 'high' | 'low';
  yAxisFormat?: string;
  currencyFormat?: Currency;
}

export const DEFAULT_DECOMPOSITION_TREE_FORM_DATA: Partial<DecompositionTreeFormData> =
  {
    topPerLevel: 8,
    defaultLevels: 2,
    autoAiMode: 'high',
  };

export interface DecompositionTreeChartProps extends ChartProps {
  formData: DecompositionTreeFormData;
  queriesData: ChartDataResponseResult[];
}

export interface DecompositionTreeTransformedProps {
  width: number;
  height: number;
  data: DataRecord[];
  metricLabel: string;
  explainByColumns: string[];
  topPerLevel: number;
  defaultLevels: number;
  autoAiMode: 'high' | 'low';
  formatter: (v: number) => string;
  emitCrossFilters?: boolean;
  filterState?: FilterState;
  setDataMask: SetDataMaskHook;
}
