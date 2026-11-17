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
import { legendSection, showValueControl } from '../controls';
import { DEFAULT_SLOPE_FORM_DATA } from './types';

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
              default: DEFAULT_SLOPE_FORM_DATA.comparisonMode,
              options: [
                ['metrics', t('Two Metrics')],
                ['dimension', t('Period Dimension')],
              ],
              description: t(
                'Compare two metrics (e.g. Budget vs Actual) or one metric across two periods of a dimension column.',
              ),
            },
          },
        ],
        ['groupby'],
        [
          {
            name: 'start_metric',
            config: {
              ...sharedControls.metric,
              label: t('Start Metric (Left)'),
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
              label: t('End Metric (Right)'),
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
              label: t('Period / Comparison Column'),
              validators: [],
              visibility: isDimensionMode,
              description: t(
                'Column containing the two periods or states to compare left-to-right.',
              ),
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
              description: t(
                'Exact column value to plot on the left. Leave blank to use the first sorted value.',
              ),
            },
          },
        ],
        [
          {
            name: 'end_period_value',
            config: {
              type: 'TextControl',
              label: t('End Period Value (optional)'),
              renderTrigger: true,
              default: '',
              visibility: isDimensionMode,
              description: t(
                'Exact column value to plot on the right. Leave blank to use the last sorted value.',
              ),
            },
          },
        ],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'start_label',
            config: {
              type: 'TextControl',
              label: t('Left Axis Label'),
              renderTrigger: true,
              default: '',
            },
          },
          {
            name: 'end_label',
            config: {
              type: 'TextControl',
              label: t('Right Axis Label'),
              renderTrigger: true,
              default: '',
            },
          },
        ],
        [
          {
            name: 'slope_color_mode',
            config: {
              type: 'SelectControl',
              label: t('Color By'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_SLOPE_FORM_DATA.slopeColorMode,
              choices: [
                ['direction', t('Change Direction (Increase / Decrease)')],
                ['category', t('Category Color Scheme')],
              ],
            },
          },
        ],
        [
          {
            name: 'color_scheme',
            config: {
              ...sharedControls.color_scheme,
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                controls?.slope_color_mode?.value === 'category',
            },
          },
        ],
        [
          {
            name: 'increase_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Increase Color'),
              renderTrigger: true,
              default: DEFAULT_SLOPE_FORM_DATA.increaseColor,
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                (controls?.slope_color_mode?.value ?? 'direction') ===
                'direction',
            },
          },
          {
            name: 'decrease_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Decrease Color'),
              renderTrigger: true,
              default: DEFAULT_SLOPE_FORM_DATA.decreaseColor,
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                (controls?.slope_color_mode?.value ?? 'direction') ===
                'direction',
            },
          },
        ],
        [showValueControl],
        [
          {
            name: 'show_delta',
            config: {
              type: 'CheckboxControl',
              label: t('Show Change Delta'),
              renderTrigger: true,
              default: DEFAULT_SLOPE_FORM_DATA.showDelta,
            },
          },
        ],
        [
          {
            name: 'delta_mode',
            config: {
              type: 'SelectControl',
              label: t('Delta Format'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_SLOPE_FORM_DATA.deltaMode,
              choices: [
                ['both', t('Value and %')],
                ['percent', t('Percent Only')],
                ['absolute', t('Value Only')],
              ],
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                Boolean(controls?.show_delta?.value),
            },
          },
        ],
        [
          {
            name: 'line_width',
            config: {
              type: 'SliderControl',
              label: t('Line Width'),
              renderTrigger: true,
              min: 1,
              max: 6,
              step: 0.5,
              default: DEFAULT_SLOPE_FORM_DATA.lineWidth,
            },
          },
          {
            name: 'marker_size',
            config: {
              type: 'SliderControl',
              label: t('Endpoint Size'),
              renderTrigger: true,
              min: 4,
              max: 14,
              step: 1,
              default: DEFAULT_SLOPE_FORM_DATA.markerSize,
            },
          },
        ],
        ...legendSection,
        [<ControlSubSectionHeader>{t('Format')}</ControlSubSectionHeader>],
        ['y_axis_format'],
        ['currency_format'],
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
