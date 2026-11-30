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
  ControlSubSectionHeader,
  getStandardizedControls,
  sharedControls,
} from '@superset-ui/chart-controls';
import { DEFAULT_HIGHLIGHT_TABLE_FORM_DATA } from './types';

const isSequential = ({ controls }: ControlPanelsContainerProps) =>
  (controls?.color_scale_type?.value ?? 'sequential') === 'sequential';
const isDiverging = ({ controls }: ControlPanelsContainerProps) =>
  controls?.color_scale_type?.value === 'diverging';

const SORT_CHOICES: [string, string][] = [
  ['total_desc', t('Total descending')],
  ['total_asc', t('Total ascending')],
  ['alpha_asc', t('Alphabetical A → Z')],
  ['alpha_desc', t('Alphabetical Z → A')],
];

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
              label: t('Row Dimensions'),
              description: t(
                'Dimensions displayed as rows on the left side of the matrix.',
              ),
            },
          },
        ],
        [
          {
            name: 'x_axis',
            config: {
              ...sharedControls.x_axis,
              label: t('Column Dimension (optional)'),
              validators: [],
              description: t(
                'Dimension pivoted into columns across the top. Leave empty to display selected metrics side-by-side.',
              ),
            },
          },
        ],
        ['metrics'],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    {
      label: t('Color & Formatting'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'normalize_across',
            config: {
              type: 'SelectControl',
              label: t('Normalize Color Scale Across'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.normalizeAcross,
              choices: [
                ['table', t('Entire table')],
                ['row', t('Each row independently')],
                ['column', t('Each column independently')],
              ],
            },
          },
        ],
        [
          {
            name: 'color_scale_type',
            config: {
              type: 'RadioButtonControl',
              label: t('Palette Mode'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.colorScaleType,
              options: [
                ['sequential', t('Sequential')],
                ['diverging', t('Diverging (Low → Mid → High)')],
              ],
            },
          },
        ],
        [
          {
            name: 'linear_color_scheme',
            config: {
              ...sharedControls.linear_color_scheme,
              renderTrigger: true,
              visibility: isSequential,
            },
          },
        ],
        [
          {
            name: 'low_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Low Value Color'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.lowColor,
              visibility: isDiverging,
            },
          },
          {
            name: 'high_color',
            config: {
              type: 'ColorPickerControl',
              label: t('High Value Color'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.highColor,
              visibility: isDiverging,
            },
          },
        ],
        [
          {
            name: 'mid_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Midpoint Neutral Color'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.midColor,
              visibility: isDiverging,
            },
          },
          {
            name: 'color_midpoint',
            config: {
              type: 'SelectControl',
              label: t('Diverging Midpoint'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.colorMidpoint,
              choices: [
                ['auto_median', t('Data median / mean center')],
                ['zero', t('Zero (0)')],
                ['custom', t('Custom value')],
              ],
              visibility: isDiverging,
            },
          },
        ],
        [
          {
            name: 'custom_midpoint',
            config: {
              type: 'TextControl',
              label: t('Custom Midpoint Value'),
              isFloat: true,
              renderTrigger: true,
              default: '',
              visibility: (props: ControlPanelsContainerProps) =>
                isDiverging(props) &&
                props.controls?.color_midpoint?.value === 'custom',
            },
          },
        ],
        [
          {
            name: 'show_color_legend',
            config: {
              type: 'CheckboxControl',
              label: t('Show Color Scale Bar'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.showColorLegend,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
    {
      label: t('Totals, Sorting & Density'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'show_row_totals',
            config: {
              type: 'CheckboxControl',
              label: t('Show Row Totals'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.showRowTotals,
            },
          },
          {
            name: 'show_col_totals',
            config: {
              type: 'CheckboxControl',
              label: t('Show Column Totals'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.showColTotals,
            },
          },
        ],
        [
          {
            name: 'show_grand_total',
            config: {
              type: 'CheckboxControl',
              label: t('Show Grand Total'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.showGrandTotal,
            },
          },
        ],
        [<ControlSubSectionHeader>{t('Sorting')}</ControlSubSectionHeader>],
        [
          {
            name: 'sort_rows',
            config: {
              type: 'SelectControl',
              label: t('Sort Rows'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.sortRows,
              choices: SORT_CHOICES,
            },
          },
          {
            name: 'sort_cols',
            config: {
              type: 'SelectControl',
              label: t('Sort Columns'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.sortCols,
              choices: SORT_CHOICES,
            },
          },
        ],
        [
          {
            name: 'cell_padding',
            config: {
              type: 'RadioButtonControl',
              label: t('Density'),
              renderTrigger: true,
              default: DEFAULT_HIGHLIGHT_TABLE_FORM_DATA.cellPadding,
              options: [
                ['compact', t('Compact')],
                ['comfortable', t('Comfortable')],
              ],
            },
          },
        ],
      ],
    },
  ],
  formDataOverrides: formData => ({
    ...formData,
    x_axis: getStandardizedControls().shiftColumn(),
    groupby: getStandardizedControls().popAllColumns(),
    metrics: getStandardizedControls().popAllMetrics(),
  }),
};

export default config;
