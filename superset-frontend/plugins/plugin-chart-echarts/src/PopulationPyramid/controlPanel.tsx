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
import { DEFAULT_PYRAMID_FORM_DATA } from './types';

const isDimensionMode = ({ controls }: ControlPanelsContainerProps) =>
  (controls?.data_mode?.value ?? 'dimension') === 'dimension';
const isMetricsMode = ({ controls }: ControlPanelsContainerProps) =>
  controls?.data_mode?.value === 'metrics';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'data_mode',
            config: {
              type: 'RadioButtonControl',
              label: t('Data Structure'),
              default: DEFAULT_PYRAMID_FORM_DATA.dataMode,
              options: [
                ['dimension', t('1 Metric + Split Dimension')],
                ['metrics', t('Left & Right Metrics')],
              ],
              description: t(
                'Split a single population metric across two values of a dimension (e.g. Gender), or select separate left and right metrics.',
              ),
            },
          },
        ],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Bracket / Cohort Dimension'),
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
            name: 'split_column',
            config: {
              ...sharedControls.entity,
              label: t('Side Split Dimension'),
              validators: [],
              visibility: isDimensionMode,
              description: t(
                'Binary dimension dividing left vs right bars (e.g. Gender, Group).',
              ),
            },
          },
        ],
        [
          {
            name: 'left_group_value',
            config: {
              type: 'TextControl',
              label: t('Left Group Value (optional)'),
              renderTrigger: true,
              default: '',
              visibility: isDimensionMode,
            },
          },
          {
            name: 'right_group_value',
            config: {
              type: 'TextControl',
              label: t('Right Group Value (optional)'),
              renderTrigger: true,
              default: '',
              visibility: isDimensionMode,
            },
          },
        ],
        [
          {
            name: 'left_metric',
            config: {
              ...sharedControls.metric,
              label: t('Left Side Metric'),
              validators: [],
              visibility: isMetricsMode,
            },
          },
        ],
        [
          {
            name: 'right_metric',
            config: {
              ...sharedControls.metric,
              label: t('Right Side Metric'),
              validators: [],
              visibility: isMetricsMode,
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
            name: 'left_label',
            config: {
              type: 'TextControl',
              label: t('Left Series Label'),
              renderTrigger: true,
              default: '',
            },
          },
          {
            name: 'right_label',
            config: {
              type: 'TextControl',
              label: t('Right Series Label'),
              renderTrigger: true,
              default: '',
            },
          },
        ],
        [
          {
            name: 'left_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Left Bar Color'),
              renderTrigger: true,
              default: DEFAULT_PYRAMID_FORM_DATA.leftColor,
            },
          },
          {
            name: 'right_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Right Bar Color'),
              renderTrigger: true,
              default: DEFAULT_PYRAMID_FORM_DATA.rightColor,
            },
          },
        ],
        [
          {
            name: 'display_as_percentage',
            config: {
              type: 'CheckboxControl',
              label: t('Normalize as % of Total Population'),
              renderTrigger: true,
              default: DEFAULT_PYRAMID_FORM_DATA.displayAsPercentage,
            },
          },
        ],
        [
          {
            name: 'symmetric_bounds',
            config: {
              type: 'CheckboxControl',
              label: t('Symmetric Left / Right Axis Scale'),
              renderTrigger: true,
              default: DEFAULT_PYRAMID_FORM_DATA.symmetricBounds,
            },
          },
        ],
        [
          {
            name: 'invert_axis',
            config: {
              type: 'CheckboxControl',
              label: t('Invert Bracket Order'),
              renderTrigger: true,
              default: DEFAULT_PYRAMID_FORM_DATA.invertAxis,
            },
          },
        ],
        [showValueControl],
        ...legendSection,
        [
          <ControlSubSectionHeader>
            {t('Axes & Format')}
          </ControlSubSectionHeader>,
        ],
        [
          {
            name: 'x_axis_format',
            config: {
              ...sharedControls.y_axis_format,
              label: t('Value Axis Format'),
            },
          },
        ],
        ['currency_format'],
        [
          {
            name: 'x_axis_label',
            config: {
              type: 'TextControl',
              label: t('Horizontal Axis Title'),
              renderTrigger: true,
              default: '',
            },
          },
          {
            name: 'y_axis_label',
            config: {
              type: 'TextControl',
              label: t('Cohort Axis Title'),
              renderTrigger: true,
              default: '',
            },
          },
        ],
      ],
    },
  ],
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
