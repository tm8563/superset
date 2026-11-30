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
import {
  legendSection,
  referenceLinesSection,
  xAxisLabelRotation,
} from '../controls';
import { DEFAULT_DUAL_AXIS_COMBO_FORM_DATA } from './types';

const SERIES_TYPE_CHOICES: [string, string][] = [
  ['bar', t('Bar')],
  ['line', t('Line')],
  ['smooth_line', t('Smooth Line')],
  ['area', t('Area')],
  ['step', t('Step Line')],
  ['scatter', t('Scatter')],
];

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
              label: t('Category Axis (X)'),
              description: t(
                'Any categorical, numeric, or temporal column used along the shared X axis.',
              ),
            },
          },
        ],
        [
          {
            name: 'metrics',
            config: {
              ...sharedControls.metrics,
              label: t('Left Axis Metrics (Y1)'),
            },
          },
        ],
        [
          {
            name: 'y2_metrics',
            config: {
              ...sharedControls.metrics,
              label: t('Right Axis Metrics (Y2)'),
              validators: [],
              description: t(
                'Metrics plotted against the independent right Y2 scale.',
              ),
            },
          },
        ],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Series Breakdown (optional)'),
            },
          },
        ],
        ['adhoc_filters'],
        ['row_limit'],
        [
          {
            name: 'sort_by',
            config: {
              type: 'SelectControl',
              label: t('Sort X Categories'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.sortBy,
              choices: [
                ['y1_desc', t('Primary Y1 metric descending')],
                ['y1_asc', t('Primary Y1 metric ascending')],
                ['y2_desc', t('Primary Y2 metric descending')],
                ['y2_asc', t('Primary Y2 metric ascending')],
                ['alpha_asc', t('Alphabetical A → Z')],
                ['alpha_desc', t('Alphabetical Z → A')],
              ],
            },
          },
        ],
      ],
    },
    sections.titleControls,
    referenceLinesSection,
    {
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        ['zoomable'],
        [
          <ControlSubSectionHeader>
            {t('Left Axis (Y1)')}
          </ControlSubSectionHeader>,
        ],
        [
          {
            name: 'y1_series_type',
            config: {
              type: 'SelectControl',
              label: t('Y1 Series Type'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y1SeriesType,
              choices: SERIES_TYPE_CHOICES,
            },
          },
          {
            name: 'y1_stack',
            config: {
              type: 'CheckboxControl',
              label: t('Stack Y1'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y1Stack,
            },
          },
        ],
        [
          {
            name: 'y1_show_value',
            config: {
              type: 'CheckboxControl',
              label: t('Show Y1 Values'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y1ShowValue,
            },
          },
          {
            name: 'y1_log_axis',
            config: {
              type: 'CheckboxControl',
              label: t('Log Y1 Scale'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y1LogAxis,
            },
          },
        ],
        [
          {
            name: 'y1_format',
            config: {
              ...sharedControls.y_axis_format,
              label: t('Y1 Number Format'),
            },
          },
        ],
        [
          {
            name: 'y1_bounds',
            config: {
              type: 'BoundsControl',
              label: t('Y1 Bounds'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y1Bounds,
            },
          },
        ],
        [
          {
            name: 'y1_axis_title',
            config: {
              type: 'TextControl',
              label: t('Y1 Axis Title'),
              renderTrigger: true,
              default: '',
            },
          },
        ],
        [
          <ControlSubSectionHeader>
            {t('Right Axis (Y2)')}
          </ControlSubSectionHeader>,
        ],
        [
          {
            name: 'y2_series_type',
            config: {
              type: 'SelectControl',
              label: t('Y2 Series Type'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y2SeriesType,
              choices: SERIES_TYPE_CHOICES,
            },
          },
          {
            name: 'y2_stack',
            config: {
              type: 'CheckboxControl',
              label: t('Stack Y2'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y2Stack,
            },
          },
        ],
        [
          {
            name: 'y2_show_value',
            config: {
              type: 'CheckboxControl',
              label: t('Show Y2 Values'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y2ShowValue,
            },
          },
          {
            name: 'y2_log_axis',
            config: {
              type: 'CheckboxControl',
              label: t('Log Y2 Scale'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y2LogAxis,
            },
          },
        ],
        [
          {
            name: 'y2_format',
            config: {
              ...sharedControls.y_axis_format,
              label: t('Y2 Number Format'),
            },
          },
        ],
        [
          {
            name: 'y2_bounds',
            config: {
              type: 'BoundsControl',
              label: t('Y2 Bounds'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.y2Bounds,
            },
          },
        ],
        [
          {
            name: 'y2_axis_title',
            config: {
              type: 'TextControl',
              label: t('Y2 Axis Title'),
              renderTrigger: true,
              default: '',
            },
          },
        ],
        [
          {
            name: 'align_y_axes_zero',
            config: {
              type: 'CheckboxControl',
              label: t('Align Y1 & Y2 Zeros'),
              renderTrigger: true,
              default: DEFAULT_DUAL_AXIS_COMBO_FORM_DATA.alignYAxesZero,
            },
          },
        ],
        ['currency_format'],
        ...legendSection,
        [<ControlSubSectionHeader>{t('X Axis')}</ControlSubSectionHeader>],
        [xAxisLabelRotation],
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
