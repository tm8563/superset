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
  ControlPanelsContainerProps,
  getStandardizedControls,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { DEFAULT_WAFFLE_FORM_DATA } from './types';

const isSingleGoalMode = ({ controls }: ControlPanelsContainerProps) =>
  !controls?.groupby?.value ||
  (Array.isArray(controls.groupby.value) &&
    controls.groupby.value.length === 0);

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
              label: t('Categories (leave blank for Goal Mode)'),
              validators: [],
              description: t(
                'Dimension breaking the grid into proportional categories, or leave empty for a single KPI progress-to-goal waffle.',
              ),
            },
          },
        ],
        ['metric'],
        [
          {
            name: 'goal_metric',
            config: {
              ...sharedControls.metric,
              label: t('Goal Target Metric (optional)'),
              validators: [],
              clearable: true,
              visibility: isSingleGoalMode,
            },
          },
        ],
        [
          {
            name: 'goal_value',
            config: {
              type: 'TextControl',
              isFloat: true,
              label: t('Static Goal Target (when Goal Metric blank)'),
              renderTrigger: true,
              default: DEFAULT_WAFFLE_FORM_DATA.goalValue,
              visibility: isSingleGoalMode,
            },
          },
        ],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Waffle Grid & Styling'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'grid_rows',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Grid Rows'),
              min: 5,
              max: 20,
              step: 1,
              default: DEFAULT_WAFFLE_FORM_DATA.gridRows,
            },
          },
          {
            name: 'grid_cols',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Grid Columns'),
              min: 5,
              max: 20,
              step: 1,
              default: DEFAULT_WAFFLE_FORM_DATA.gridCols,
            },
          },
        ],
        [
          {
            name: 'cell_shape',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Tile Shape'),
              default: DEFAULT_WAFFLE_FORM_DATA.cellShape,
              options: [
                ['rounded', t('Rounded')],
                ['square', t('Square')],
                ['circle', t('Dot')],
              ],
            },
          },
        ],
        [
          {
            name: 'fill_direction',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Fill Direction'),
              default: DEFAULT_WAFFLE_FORM_DATA.fillDirection,
              options: [
                ['bottom_up', t('Bottom to Top')],
                ['top_down', t('Top to Bottom')],
              ],
            },
          },
        ],
        [
          {
            name: 'top_n',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Max Categories (rest grouped as Other)'),
              min: 2,
              max: 16,
              step: 1,
              default: DEFAULT_WAFFLE_FORM_DATA.topN,
            },
          },
        ],
        [
          {
            name: 'show_legend',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Legend Summary'),
              default: DEFAULT_WAFFLE_FORM_DATA.showLegend,
            },
          },
          {
            name: 'show_header_summary',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Percentage Headline'),
              default: DEFAULT_WAFFLE_FORM_DATA.showHeaderSummary,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  controlOverrides: {
    groupby: { multi: true },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
