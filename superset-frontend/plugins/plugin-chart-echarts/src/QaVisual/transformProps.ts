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
import { buildCurrencyAwareFormatter } from '../utils/categoricalChart';
import {
  DEFAULT_QA_VISUAL_FORM_DATA,
  QaVisualChartProps,
  QaVisualTransformedProps,
} from './types';

export function parseDatasourceRef(datasource: unknown): {
  id: number | null;
  type: string;
} {
  const raw = String(datasource ?? '');
  const [idPart, typePart] = raw.split('__');
  const parsed = Number(idPart);
  return {
    id: Number.isInteger(parsed) && parsed > 0 ? parsed : null,
    type: typePart || 'table',
  };
}

export default function transformProps(
  chartProps: QaVisualChartProps,
): QaVisualTransformedProps {
  const { width, height, formData, rawFormData, hooks, emitCrossFilters } =
    chartProps;
  const { setDataMask = () => {} } = hooks;

  const merged = { ...DEFAULT_QA_VISUAL_FORM_DATA, ...formData };
  const ds = parseDatasourceRef(rawFormData?.datasource ?? formData.datasource);
  const formatter = buildCurrencyAwareFormatter(
    merged.yAxisFormat,
    merged.currencyFormat,
  );

  return {
    width,
    height,
    datasourceId: ds.id,
    datasourceType: ds.type,
    defaultQuestion: String(
      rawFormData?.default_question ?? merged.defaultQuestion ?? '',
    ),
    useAiPlanner: Boolean(
      rawFormData?.use_ai_planner ?? merged.useAiPlanner ?? true,
    ),
    colorScheme: merged.colorScheme,
    formatter,
    emitCrossFilters,
    setDataMask,
  };
}
