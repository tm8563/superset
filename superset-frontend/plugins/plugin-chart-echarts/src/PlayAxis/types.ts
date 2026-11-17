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
  BinaryQueryObjectFilterClause,
  ChartDataResponseResult,
  ChartProps,
  DataRecordValue,
  QueryFormColumn,
  QueryFormData,
  SetDataMaskHook,
} from '@superset-ui/core';
import { Refs } from '../types';

export type PlayAxisFormData = QueryFormData & {
  xAxis?: QueryFormColumn;
  groupby?: QueryFormColumn[];
  stepDurationMs: number;
  loopPlayback: boolean;
  autoPlay: boolean;
  showStepPills: boolean;
  xAxisTimeFormat?: string;
  colorScheme?: string;
};

export const DEFAULT_PLAY_AXIS_FORM_DATA: Partial<PlayAxisFormData> = {
  stepDurationMs: 1400,
  loopPlayback: true,
  autoPlay: false,
  showStepPills: true,
};

export interface PlayAxisStep {
  index: number;
  label: string;
  rawValue: DataRecordValue;
  filterClause: BinaryQueryObjectFilterClause | null;
}

export interface PlayAxisChartProps extends ChartProps {
  formData: PlayAxisFormData;
  queriesData: ChartDataResponseResult[];
}

export interface PlayAxisTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  columnLabel: string;
  steps: PlayAxisStep[];
  activeStepIndex: number | null;
  stepDurationMs: number;
  loopPlayback: boolean;
  autoPlay: boolean;
  showStepPills: boolean;
  accentColor: string;
  setDataMask: SetDataMaskHook;
}
