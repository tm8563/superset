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
  CurrencyFormatter,
  NumberFormatter,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
  SetDataMaskHook,
} from '@superset-ui/core';
import { Refs } from '../types';
import { NarrativeLang, NarrativeResult } from '../utils/statsMath';

export type SmartNarrativeFormData = QueryFormData & {
  xAxis?: QueryFormColumn;
  groupby?: QueryFormColumn[];
  metrics?: QueryFormMetric[];
  narrativeLang: NarrativeLang;
  maxBullets: number;
  showKpis: boolean;
  showHeadline: boolean;
  customIntro: string;
  colorScheme?: string;
  yAxisFormat?: string;
  currencyFormat?: Currency;
};

export const DEFAULT_SMART_NARRATIVE_FORM_DATA: Partial<SmartNarrativeFormData> =
  {
    narrativeLang: 'en',
    maxBullets: 5,
    showKpis: true,
    showHeadline: true,
    customIntro: '',
  };

export interface SmartNarrativeChartProps extends ChartProps {
  formData: SmartNarrativeFormData;
  queriesData: ChartDataResponseResult[];
}

export interface SmartNarrativeTransformedProps {
  width: number;
  height: number;
  refs: Refs;
  lang: NarrativeLang;
  rowsCount: number;
  narrativeByLang: Record<NarrativeLang, NarrativeResult>;
  accentColor: string;
  showKpis: boolean;
  showHeadline: boolean;
  customIntro: string;
  selectedKey?: string;
  formatter: NumberFormatter | CurrencyFormatter;
  emitCrossFilters?: boolean;
  setDataMask: SetDataMaskHook;
}
