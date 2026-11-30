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
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
} from '@superset-ui/core';
import {
  BaseChartProps,
  BaseTransformedProps,
  ContextMenuTransformedProps,
  CrossFilterTransformedProps,
} from '../types';

export type PackedBubblesLabelType = 'key' | 'value' | 'key_value';

export type EchartsPackedBubblesFormData = QueryFormData & {
  colorScheme?: string;
  groupby: QueryFormColumn[];
  metric?: QueryFormMetric;
  /** Colour the bubbles by the first dimension when there are several. */
  colorByFirstDimension: boolean;
  showLabels: boolean;
  labelType: PackedBubblesLabelType;
  numberFormat: string;
};

export interface EchartsPackedBubblesChartProps extends BaseChartProps<EchartsPackedBubblesFormData> {
  formData: EchartsPackedBubblesFormData;
}

// @ts-expect-error the query fields come from the saved chart
export const DEFAULT_FORM_DATA: EchartsPackedBubblesFormData = {
  groupby: [],
  colorByFirstDimension: true,
  showLabels: true,
  labelType: 'key_value',
  numberFormat: 'SMART_NUMBER',
};

export type PackedBubblesChartTransformedProps =
  BaseTransformedProps<EchartsPackedBubblesFormData> &
    CrossFilterTransformedProps &
    ContextMenuTransformedProps;
