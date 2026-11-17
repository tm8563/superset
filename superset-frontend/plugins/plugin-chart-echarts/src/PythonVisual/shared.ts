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
import { t } from '@apache-superset/core/translation';
import {
  buildQueryContext,
  ChartDataResponseResult,
  ChartProps,
  ensureIsArray,
  QueryFormColumn,
  QueryFormData,
  QueryFormMetric,
} from '@superset-ui/core';
import {
  ControlPanelConfig,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { ScriptVisualTransformedProps } from '../utils/ScriptVisualView';

export const DEFAULT_PYTHON_SCRIPT = `# Variables available: dataset (alias df), pd, np, plt, sns, PALETTE
fig, ax = plt.subplots()
if not df.empty:
    num_cols = list(df.select_dtypes(include="number").columns)
    cat_cols = [c for c in df.columns if c not in num_cols]
    y_col = num_cols[0] if num_cols else None
    if cat_cols and y_col:
        grouped = df.groupby(cat_cols[0])[y_col].sum().sort_values(ascending=False).head(12)
        grouped.plot(kind="barh", ax=ax, color=PALETTE[0])
        ax.invert_yaxis()
        ax.set_xlabel(y_col)
        ax.set_title(f"{y_col} by {cat_cols[0]} (Python / Matplotlib)")
    elif y_col:
        if sns is not None:
            sns.histplot(df[y_col].dropna(), kde=True, ax=ax, color=PALETTE[0])
        else:
            ax.hist(df[y_col].dropna(), bins=15, color=PALETTE[0])
        ax.set_title(f"Distribution of {y_col}")
else:
    ax.text(0.5, 0.5, "Add columns/metrics in Query to plot df", ha="center", va="center")
ax.grid(axis="x", linestyle="--", alpha=0.4)
plt.tight_layout()`;

export interface PythonVisualFormData extends QueryFormData {
  groupby?: QueryFormColumn[];
  metrics?: QueryFormMetric[];
  scriptCode?: string;
  showCodePanel?: boolean;
}

export interface PythonVisualChartProps extends ChartProps {
  formData: PythonVisualFormData;
  queriesData: ChartDataResponseResult[];
}

export function buildQuery(formData: QueryFormData) {
  const columns = ensureIsArray(formData.groupby);
  const metrics = ensureIsArray(formData.metrics);
  return buildQueryContext(formData, baseQueryObject => [
    {
      ...baseQueryObject,
      columns,
      metrics,
      row_limit: Math.min(Number(baseQueryObject.row_limit) || 2000, 10000),
    },
  ]);
}

export function transformProps(
  chartProps: PythonVisualChartProps,
): ScriptVisualTransformedProps {
  const { width, height, formData, rawFormData, queriesData } = chartProps;
  const { data = [] } = queriesData[0] ?? {};
  const rawSliceId = rawFormData?.slice_id ?? formData.sliceId;
  const sliceId =
    typeof rawSliceId === 'number' && rawSliceId > 0 ? rawSliceId : undefined;
  const code = String(
    rawFormData?.script_code ?? formData.scriptCode ?? DEFAULT_PYTHON_SCRIPT,
  );
  return {
    width,
    height,
    language: 'python',
    sliceId,
    scriptCode: code,
    showCodePanel: Boolean(
      rawFormData?.show_code_panel ?? formData.showCodePanel ?? true,
    ),
    data,
  };
}

export const controlPanel: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Dataset Fields (df)'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Columns Passed To df'),
              validators: [],
            },
          },
        ],
        [
          {
            name: 'metrics',
            config: {
              ...sharedControls.metrics,
              validators: [],
            },
          },
        ],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Python Script (Matplotlib / Seaborn)'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'script_code',
            config: {
              type: 'TextAreaControl',
              language: 'python',
              renderTrigger: true,
              label: t('Python Visualization Code'),
              default: DEFAULT_PYTHON_SCRIPT,
              height: 260,
              description: t(
                'Available globals: dataset (df), pd, np, plt, sns, PALETTE. Requires Chart write permission to modify; Viewers run only the saved chart script cleanly inside a sandboxed subprocess.',
              ),
            },
          },
        ],
        [
          {
            name: 'show_code_panel',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Collapsible Code & Console Drawer'),
              default: true,
            },
          },
        ],
      ],
    },
  ],
  controlOverrides: {
    groupby: { multi: true },
    metrics: { multi: true },
  },
};
