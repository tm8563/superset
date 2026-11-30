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
  getStandardizedControls,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { DEFAULT_MULTI_ROW_CARD_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Card Grouping (optional)'),
              validators: [],
              description: t(
                'Optional dimension creating one Multi-row Card per group. Leave blank to display all metrics inside an overall KPI grid.',
              ),
            },
          },
        ],
        ['metrics'],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Card Layout & Formatting'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'card_layout',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Metric Arrangement'),
              default: DEFAULT_MULTI_ROW_CARD_FORM_DATA.cardLayout,
              options: [
                ['row', t('Horizontal Rows')],
                ['column', t('Stacked Columns')],
              ],
            },
          },
        ],
        [
          {
            name: 'cards_per_row',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Cards Per Row'),
              min: 1,
              max: 4,
              step: 1,
              default: DEFAULT_MULTI_ROW_CARD_FORM_DATA.cardsPerRow,
            },
          },
        ],
        ['color_scheme'],
        [
          {
            name: 'show_accent_bar',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Left Accent Strip'),
              default: DEFAULT_MULTI_ROW_CARD_FORM_DATA.showAccentBar,
            },
          },
        ],
        [
          {
            name: 'show_delta_vs_mean',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show % Delta vs Average'),
              default: DEFAULT_MULTI_ROW_CARD_FORM_DATA.showDeltaVsMean,
            },
          },
        ],
        [
          {
            name: 'compact_density',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Compact Card Density'),
              default: DEFAULT_MULTI_ROW_CARD_FORM_DATA.compactDensity,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  controlOverrides: {
    groupby: {
      multi: true,
    },
    metrics: {
      multi: true,
    },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metrics: getStandardizedControls().popAllMetrics(),
  }),
};

export default config;
