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
  ControlPanelConfig,
  ControlSubSectionHeader,
  getStandardizedControls,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { legendSection, xAxisLabelRotation } from '../controls';
import { DEFAULT_RIBBON_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'x_axis',
            config: {
              ...sharedControls.x_axis,
              label: t('X-Axis (Time / Stage)'),
            },
          },
        ],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Series (Categories)'),
            },
          },
        ],
        ['metric'],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'rank_order',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Top Rank Criteria'),
              default: DEFAULT_RIBBON_FORM_DATA.rankOrder,
              options: [
                ['desc', t('Highest on top')],
                ['asc', t('Lowest on top')],
              ],
            },
          },
        ],
        [
          {
            name: 'normalize_percent',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('100% Normalized Columns'),
              default: DEFAULT_RIBBON_FORM_DATA.normalizePercent,
            },
          },
        ],
        [
          {
            name: 'top_n',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Max Series Shown'),
              min: 2,
              max: 20,
              step: 1,
              default: DEFAULT_RIBBON_FORM_DATA.topN,
            },
          },
        ],
        [
          {
            name: 'ribbon_opacity',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Ribbon Opacity'),
              min: 0.1,
              max: 0.85,
              step: 0.05,
              default: DEFAULT_RIBBON_FORM_DATA.ribbonOpacity,
            },
          },
        ],
        [
          {
            name: 'column_width_pct',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Column Width (%)'),
              min: 20,
              max: 75,
              step: 2,
              default: DEFAULT_RIBBON_FORM_DATA.columnWidthPct,
            },
          },
        ],
        [
          {
            name: 'show_values',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Rank & Value Labels'),
              default: DEFAULT_RIBBON_FORM_DATA.showValues,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
        [xAxisLabelRotation],
        [
          <ControlSubSectionHeader key="legend">
            {t('Legend')}
          </ControlSubSectionHeader>,
        ],
        ...legendSection.slice(1),
      ],
    },
  ],
  controlOverrides: {
    x_axis: {
      default: null,
      description: t('Ordered time or stage dimension across columns.'),
    },
    groupby: {
      multi: true,
    },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
