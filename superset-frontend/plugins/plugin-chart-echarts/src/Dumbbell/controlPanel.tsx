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
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { legendSection, xAxisLabelRotation } from '../controls';
import { OrientationType } from '../Timeseries/types';
import { DEFAULT_DUMBBELL_FORM_DATA } from './types';

const isMetricsMode = ({ controls }: ControlPanelsContainerProps) =>
  (controls?.comparison_mode?.value ?? 'metrics') === 'metrics';
const isDimensionMode = ({ controls }: ControlPanelsContainerProps) =>
  controls?.comparison_mode?.value === 'dimension';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'comparison_mode',
            config: {
              type: 'RadioButtonControl',
              label: t('Comparison Source'),
              default: DEFAULT_DUMBBELL_FORM_DATA.comparisonMode,
              options: [
                ['metrics', t('Two Metrics')],
                ['dimension', t('Period Dimension')],
              ],
            },
          },
        ],
        ['groupby'],
        [
          {
            name: 'start_metric',
            config: {
              ...sharedControls.metric,
              label: t('Start / Baseline Metric'),
              validators: [],
              visibility: isMetricsMode,
            },
          },
        ],
        [
          {
            name: 'end_metric',
            config: {
              ...sharedControls.metric,
              label: t('End / Target Metric'),
              validators: [],
              visibility: isMetricsMode,
            },
          },
        ],
        [
          {
            name: 'metric',
            config: {
              ...sharedControls.metric,
              validators: [],
              visibility: isDimensionMode,
            },
          },
        ],
        [
          {
            name: 'period_column',
            config: {
              ...sharedControls.entity,
              label: t('Period / Group Column'),
              validators: [],
              visibility: isDimensionMode,
            },
          },
        ],
        [
          {
            name: 'start_period_value',
            config: {
              type: 'TextControl',
              label: t('Start Period Value (optional)'),
              renderTrigger: true,
              default: '',
              visibility: isDimensionMode,
            },
          },
          {
            name: 'end_period_value',
            config: {
              type: 'TextControl',
              label: t('End Period Value (optional)'),
              renderTrigger: true,
              default: '',
              visibility: isDimensionMode,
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
              label: t('Sort Categories'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.sortBy,
              choices: [
                ['gap_desc', t('Gap magnitude descending')],
                ['gap_asc', t('Gap magnitude ascending')],
                ['end_desc', t('End value descending')],
                ['start_desc', t('Start value descending')],
                ['alpha_asc', t('Alphabetical A → Z')],
              ],
            },
          },
        ],
      ],
    },
    sections.titleControls,
    {
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'orientation',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Orientation'),
              default: DEFAULT_DUMBBELL_FORM_DATA.orientation,
              options: [
                [OrientationType.Horizontal, t('Horizontal')],
                [OrientationType.Vertical, t('Vertical')],
              ],
            },
          },
        ],
        [
          {
            name: 'start_label',
            config: {
              type: 'TextControl',
              label: t('Start Series Label'),
              renderTrigger: true,
              default: '',
            },
          },
          {
            name: 'end_label',
            config: {
              type: 'TextControl',
              label: t('End Series Label'),
              renderTrigger: true,
              default: '',
            },
          },
        ],
        [
          {
            name: 'start_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Start Point Color'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.startColor,
            },
          },
          {
            name: 'end_color',
            config: {
              type: 'ColorPickerControl',
              label: t('End Point Color'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.endColor,
            },
          },
        ],
        [
          {
            name: 'color_gap_by_direction',
            config: {
              type: 'CheckboxControl',
              label: t('Color Gap Connector by Direction'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.colorGapByDirection,
            },
          },
        ],
        [
          {
            name: 'increase_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Positive Gap Color'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.increaseColor,
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                Boolean(controls?.color_gap_by_direction?.value),
            },
          },
          {
            name: 'decrease_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Negative Gap Color'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.decreaseColor,
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                Boolean(controls?.color_gap_by_direction?.value),
            },
          },
        ],
        [
          {
            name: 'show_delta_label',
            config: {
              type: 'CheckboxControl',
              label: t('Show Gap Delta Labels'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.showDeltaLabel,
            },
          },
        ],
        [
          {
            name: 'marker_size',
            config: {
              type: 'SliderControl',
              label: t('Dot Size'),
              renderTrigger: true,
              min: 6,
              max: 20,
              step: 1,
              default: DEFAULT_DUMBBELL_FORM_DATA.markerSize,
            },
          },
          {
            name: 'connector_width',
            config: {
              type: 'SliderControl',
              label: t('Connector Width'),
              renderTrigger: true,
              min: 2,
              max: 8,
              step: 0.5,
              default: DEFAULT_DUMBBELL_FORM_DATA.connectorWidth,
            },
          },
        ],
        ...legendSection,
        [
          <ControlSubSectionHeader>
            {t('Axis & Format')}
          </ControlSubSectionHeader>,
        ],
        ['y_axis_format'],
        ['currency_format'],
        [xAxisLabelRotation],
        [
          {
            name: 'y_axis_title',
            config: {
              type: 'TextControl',
              label: t('Value Axis Title'),
              renderTrigger: true,
              default: DEFAULT_DUMBBELL_FORM_DATA.yAxisTitle,
            },
          },
        ],
      ],
    },
  ],
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    start_metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
