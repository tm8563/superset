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
import { DEFAULT_ERROR_BAR_FORM_DATA } from './types';

const isExplicitBounds = ({ controls }: ControlPanelsContainerProps) =>
  controls?.error_mode?.value === 'explicit';

const isLineChartStyle = ({ controls }: ControlPanelsContainerProps) =>
  controls?.chart_style?.value === 'line';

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
              label: t('Category Axis'),
              description: t(
                'Dimension producing one center value and confidence interval per category.',
              ),
            },
          },
        ],
        [
          {
            name: 'detail_columns',
            config: {
              ...sharedControls.groupby,
              label: t('Sample Breakdown (optional)'),
              validators: [],
              description: t(
                'Optional detail dimension generating samples per category for automatic CI / SD / SE / Min-Max computation.',
              ),
            },
          },
        ],
        ['metric'],
        [
          {
            name: 'error_mode',
            config: {
              type: 'SelectControl',
              label: t('Interval Method'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_ERROR_BAR_FORM_DATA.errorMode,
              choices: [
                ['ci95', t('95% Confidence Interval (Student-t)')],
                ['sd1', t('± 1 Standard Deviation')],
                ['sd2', t('± 2 Standard Deviations')],
                ['se', t('± 1 Standard Error (SE)')],
                ['minmax', t('Min / Max Range')],
                ['explicit', t('Explicit Lower & Upper Metrics')],
              ],
            },
          },
        ],
        [
          {
            name: 'lower_metric',
            config: {
              ...sharedControls.metric,
              label: t('Lower Bound Metric'),
              validators: [],
              clearable: true,
              visibility: isExplicitBounds,
            },
          },
          {
            name: 'upper_metric',
            config: {
              ...sharedControls.metric,
              label: t('Upper Bound Metric'),
              validators: [],
              clearable: true,
              visibility: isExplicitBounds,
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
            name: 'chart_style',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Base Mark Style'),
              default: DEFAULT_ERROR_BAR_FORM_DATA.chartStyle,
              options: [
                ['bar', t('Bar')],
                ['line', t('Line')],
                ['point', t('Point')],
              ],
            },
          },
        ],
        [
          {
            name: 'orientation',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Orientation'),
              default: DEFAULT_ERROR_BAR_FORM_DATA.orientation,
              options: [
                [OrientationType.Vertical, t('Vertical')],
                [OrientationType.Horizontal, t('Horizontal')],
              ],
            },
          },
        ],
        [
          {
            name: 'sort_order',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              clearable: false,
              label: t('Sort Categories'),
              default: DEFAULT_ERROR_BAR_FORM_DATA.sortOrder,
              choices: [
                ['none', t('Query Order')],
                ['desc', t('Center Value Descending')],
                ['asc', t('Center Value Ascending')],
              ],
            },
          },
        ],
        ['color_scheme'],
        [
          {
            name: 'cap_width',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Whisker Cap Width (px)'),
              min: 6,
              max: 28,
              step: 2,
              default: DEFAULT_ERROR_BAR_FORM_DATA.capWidth,
            },
          },
          {
            name: 'whisker_width',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Whisker Line Width (px)'),
              min: 1,
              max: 5,
              step: 0.5,
              default: DEFAULT_ERROR_BAR_FORM_DATA.whiskerWidth,
            },
          },
        ],
        [
          {
            name: 'show_confidence_band',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Shade Confidence Band'),
              default: DEFAULT_ERROR_BAR_FORM_DATA.showConfidenceBand,
              visibility: isLineChartStyle,
            },
          },
          {
            name: 'show_value_labels',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Center Values'),
              default: DEFAULT_ERROR_BAR_FORM_DATA.showValueLabels,
            },
          },
        ],
        ...legendSection,
        [
          <ControlSubSectionHeader key="axis">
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
              default: DEFAULT_ERROR_BAR_FORM_DATA.yAxisTitle,
            },
          },
        ],
      ],
    },
  ],
  controlOverrides: {
    groupby: { multi: true },
    detail_columns: { multi: true },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
