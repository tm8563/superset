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
import { xAxisLabelRotation } from '../controls';
import { OrientationType } from '../Timeseries/types';
import { DEFAULT_SPAN_CHART_FORM_DATA } from './types';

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
              label: t('Category Dimension'),
              description: t(
                'Categories represented by one floating min-to-max range capsule each.',
              ),
            },
          },
        ],
        [
          {
            name: 'detail_columns',
            config: {
              ...sharedControls.groupby,
              label: t('Sample Breakdown (Auto Min/Max)'),
              validators: [],
              description: t(
                'Optional detail column to compute empirical Min and Max across samples when Explicit Start/End metrics are not set.',
              ),
            },
          },
        ],
        [
          {
            name: 'metric',
            config: {
              ...sharedControls.metric,
              label: t('Sample Value Metric'),
              validators: [],
              clearable: true,
            },
          },
        ],
        [
          {
            name: 'start_metric',
            config: {
              ...sharedControls.metric,
              label: t('Explicit Range Start / Min (optional)'),
              validators: [],
              clearable: true,
            },
          },
          {
            name: 'end_metric',
            config: {
              ...sharedControls.metric,
              label: t('Explicit Range End / Max (optional)'),
              validators: [],
              clearable: true,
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
            name: 'orientation',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Orientation'),
              default: DEFAULT_SPAN_CHART_FORM_DATA.orientation,
              options: [
                [OrientationType.Horizontal, t('Horizontal')],
                [OrientationType.Vertical, t('Vertical')],
              ],
            },
          },
        ],
        [
          {
            name: 'sort_by',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              clearable: false,
              label: t('Sort Categories'),
              default: DEFAULT_SPAN_CHART_FORM_DATA.sortBy,
              choices: [
                ['spread_desc', t('Spread (Max - Min) Descending')],
                ['max_desc', t('Upper Bound Descending')],
                ['min_asc', t('Lower Bound Ascending')],
                ['none', t('Query Order')],
              ],
            },
          },
        ],
        ['color_scheme'],
        [
          {
            name: 'bar_thickness',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Capsule Thickness (px)'),
              min: 6,
              max: 32,
              step: 2,
              default: DEFAULT_SPAN_CHART_FORM_DATA.barThickness,
            },
          },
        ],
        [
          {
            name: 'show_end_caps',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Min/Max End Dots'),
              default: DEFAULT_SPAN_CHART_FORM_DATA.showEndCaps,
            },
          },
          {
            name: 'show_midpoint',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Midpoint / Mean Dot'),
              default: DEFAULT_SPAN_CHART_FORM_DATA.showMidpoint,
            },
          },
        ],
        [
          {
            name: 'show_labels',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Range Labels'),
              default: DEFAULT_SPAN_CHART_FORM_DATA.showLabels,
            },
          },
        ],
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
              default: DEFAULT_SPAN_CHART_FORM_DATA.yAxisTitle,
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
