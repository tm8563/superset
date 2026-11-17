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
import { OrientationType } from '../Timeseries/types';
import { DEFAULT_CIRCLE_VIEW_FORM_DATA } from './types';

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
              label: t('Category Axis (Lanes)'),
              description: t(
                'Primary dimension creating one category lane per value.',
              ),
            },
          },
        ],
        [
          {
            name: 'detail_columns',
            config: {
              ...sharedControls.groupby,
              label: t('Circle Detail Dimension'),
              validators: [],
              description: t(
                'Dimension breaking each lane into individual data circles (Tableau Detail shelf).',
              ),
            },
          },
        ],
        ['metric'],
        [
          {
            name: 'size_metric',
            config: {
              ...sharedControls.metric,
              label: t('Circle Size Metric (optional)'),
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
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.orientation,
              options: [
                [OrientationType.Vertical, t('Vertical')],
                [OrientationType.Horizontal, t('Horizontal')],
              ],
            },
          },
        ],
        ['color_scheme'],
        [
          {
            name: 'color_by',
            config: {
              type: 'SelectControl',
              label: t('Color Circles By'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.colorBy,
              choices: [
                ['lane', t('Category Lane')],
                ['detail', t('Detail Dimension')],
              ],
            },
          },
        ],
        [
          {
            name: 'jitter_amount',
            config: {
              type: 'SliderControl',
              label: t('Strip Jitter Spread'),
              renderTrigger: true,
              min: 0,
              max: 0.35,
              step: 0.02,
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.jitterAmount,
              description: t(
                'Deterministic lateral spread inside each category lane to prevent overlapping points.',
              ),
            },
          },
        ],
        [
          {
            name: 'symbol_size',
            config: {
              type: 'SliderControl',
              label: t('Circle Diameter'),
              renderTrigger: true,
              min: 5,
              max: 24,
              step: 1,
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.symbolSize,
            },
          },
          {
            name: 'opacity',
            config: {
              type: 'SliderControl',
              label: t('Circle Opacity'),
              renderTrigger: true,
              min: 0.2,
              max: 1,
              step: 0.05,
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.opacity,
            },
          },
        ],
        [
          {
            name: 'show_median_line',
            config: {
              type: 'CheckboxControl',
              label: t('Show Lane Median Marker'),
              renderTrigger: true,
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.showMedianLine,
            },
          },
          {
            name: 'show_mean_line',
            config: {
              type: 'CheckboxControl',
              label: t('Show Lane Mean Marker'),
              renderTrigger: true,
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.showMeanLine,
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
              default: DEFAULT_CIRCLE_VIEW_FORM_DATA.yAxisTitle,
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
