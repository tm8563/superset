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
  ensureIsArray,
  getColumnLabel,
  getMetricLabel,
} from '@superset-ui/core';
import {
  ActionAppChartProps,
  ActionAppTarget,
  ActionAppTransformedProps,
  CustomActionField,
  DEFAULT_ACTION_APP_FORM_DATA,
} from './types';

export function parseCustomActionFields(raw: unknown): CustomActionField[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> =>
        Boolean(
          item && typeof item === 'object' && typeof item.name === 'string',
        ),
      )
      .slice(0, 12)
      .map(item => ({
        name: String(item.name).trim(),
        label: String(item.label || item.name).trim(),
        type:
          item.type === 'number' || item.type === 'select' ? item.type : 'text',
        options: Array.isArray(item.options)
          ? item.options.map(o => String(o))
          : undefined,
      }));
  } catch {
    return [];
  }
}

export function isValidSafeAppEmbedUrl(raw: string): boolean {
  const url = String(raw || '').trim();
  if (!url) return false;
  if (url.startsWith('//') || url.includes('\\')) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function transformProps(
  chartProps: ActionAppChartProps,
): ActionAppTransformedProps {
  const { width, height, formData, rawFormData, queriesData, hooks } =
    chartProps;
  const { data = [] } = queriesData[0] ?? {};
  const { setDataMask = () => {} } = hooks;
  const merged = { ...DEFAULT_ACTION_APP_FORM_DATA, ...formData };

  const rawSliceId = rawFormData?.slice_id ?? formData.sliceId;
  const sliceId =
    typeof rawSliceId === 'number' && rawSliceId > 0 ? rawSliceId : undefined;
  const rawDashId = rawFormData?.dashboardId ?? formData.dashboardId;
  const dashboardId =
    typeof rawDashId === 'number' && rawDashId > 0 ? rawDashId : undefined;

  const actionMode = (rawFormData?.action_mode ??
    merged.actionMode ??
    'dashboard_actions') as ActionAppTarget;

  return {
    width,
    height,
    sliceId,
    dashboardId,
    data,
    groupbyColumns: ensureIsArray(formData.groupby).map(getColumnLabel),
    metricLabels: ensureIsArray(formData.metrics).map(getMetricLabel),
    actionMode,
    actionAppKey:
      String(
        rawFormData?.action_app_key ?? merged.actionAppKey ?? 'default-actions',
      ).replace(/[^A-Za-z0-9_-]/g, '') || 'default-actions',
    actionTitle: String(
      rawFormData?.action_title ??
        merged.actionTitle ??
        'Dashboard Action & Approval Log',
    ),
    allowViewerWrite: Boolean(
      rawFormData?.allow_viewer_write ?? merged.allowViewerWrite,
    ),
    customFields: parseCustomActionFields(
      rawFormData?.custom_fields_json ?? merged.customFieldsJson,
    ),
    embedUrl: String(rawFormData?.embed_url ?? merged.embedUrl ?? ''),
    setDataMask,
  };
}
