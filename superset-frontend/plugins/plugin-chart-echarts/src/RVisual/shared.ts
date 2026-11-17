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

export const DEFAULT_R_SCRIPT = `# Variables available: dataset (alias df), THEME_MODE, THEME_BG, THEME_FG, PALETTE
library(ggplot2)
if (nrow(df) > 0) {
  num_cols <- names(df)[sapply(df, is.numeric)]
  cat_cols <- setdiff(names(df), num_cols)
  if (length(cat_cols) > 0 && length(num_cols) > 0) {
    c_col <- cat_cols[1]
    y_col <- num_cols[1]
    agg <- aggregate(df[[y_col]], by = list(group = df[[c_col]]), FUN = sum, na.rm = TRUE)
    agg <- agg[order(-agg$x), , drop = FALSE]
    agg <- head(agg, 12)
    agg$group <- factor(agg$group, levels = rev(agg$group))
    p <- ggplot(agg, aes(x = group, y = x)) +
      geom_col(fill = PALETTE[1]) +
      coord_flip() +
      labs(title = paste(y_col, "by", c_col, "(R / ggplot2)"), x = c_col, y = y_col) +
      theme_minimal(base_size = 12) +
      theme(
        plot.background = element_rect(fill = THEME_BG, color = NA),
        panel.background = element_rect(fill = THEME_BG, color = NA),
        text = element_text(color = THEME_FG),
        axis.text = element_text(color = THEME_FG)
      )
    print(p)
  } else if (length(num_cols) > 0) {
    hist(df[[num_cols[1]]], col = PALETTE[1], main = paste("Histogram of", num_cols[1]), xlab = num_cols[1])
  } else {
    barplot(table(df[[1]]), col = PALETTE[1], las = 2)
  }
} else {
  plot.new()
  text(0.5, 0.5, "Add columns/metrics in Query to populate df")
}`;

export interface RVisualFormData extends QueryFormData {
  groupby?: QueryFormColumn[];
  metrics?: QueryFormMetric[];
  scriptCode?: string;
  showCodePanel?: boolean;
}

export interface RVisualChartProps extends ChartProps {
  formData: RVisualFormData;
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
  chartProps: RVisualChartProps,
): ScriptVisualTransformedProps {
  const { width, height, formData, rawFormData, queriesData } = chartProps;
  const { data = [] } = queriesData[0] ?? {};
  const rawSliceId = rawFormData?.slice_id ?? formData.sliceId;
  const sliceId =
    typeof rawSliceId === 'number' && rawSliceId > 0 ? rawSliceId : undefined;
  const code = String(
    rawFormData?.script_code ?? formData.scriptCode ?? DEFAULT_R_SCRIPT,
  );
  return {
    width,
    height,
    language: 'r',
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
      label: t('R Script (ggplot2 / Stats)'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'script_code',
            config: {
              type: 'TextAreaControl',
              language: 'r',
              renderTrigger: true,
              label: t('R Visualization Code'),
              default: DEFAULT_R_SCRIPT,
              height: 260,
              description: t(
                'Available globals: dataset (df), ggplot2, PALETTE, THEME_BG, THEME_FG. Requires Chart write permission to modify; Viewers run only the saved chart script cleanly inside a sandboxed R subprocess.',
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
