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
  DataRecord,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';

export type ActionAppTarget =
  | 'dashboard_actions'
  | 'project_codes'
  | 'embed_url';

export interface CustomActionField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select';
  options?: string[];
}

export interface ActionAppFormData extends QueryFormData {
  groupby?: QueryFormColumn[];
  metrics?: QueryFormMetric[];
  actionMode: ActionAppTarget;
  actionAppKey: string;
  actionTitle: string;
  allowViewerWrite: boolean;
  customFieldsJson?: string;
  embedUrl?: string;
}

export const DEFAULT_ACTION_APP_FORM_DATA: Partial<ActionAppFormData> = {
  actionMode: 'dashboard_actions',
  actionAppKey: 'default-actions',
  actionTitle: 'Dashboard Action & Approval Log',
  allowViewerWrite: false,
  customFieldsJson: '[]',
  embedUrl: '',
};

export interface ActionAppChartProps extends ChartProps {
  formData: ActionAppFormData;
  queriesData: ChartDataResponseResult[];
}

export interface ActionAppTransformedProps {
  width: number;
  height: number;
  sliceId?: number;
  dashboardId?: number;
  data: DataRecord[];
  groupbyColumns: string[];
  metricLabels: string[];
  actionMode: ActionAppTarget;
  actionAppKey: string;
  actionTitle: string;
  allowViewerWrite: boolean;
  customFields: CustomActionField[];
  embedUrl: string;
  setDataMask: SetDataMaskHook;
}
