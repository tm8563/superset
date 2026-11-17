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
  D3_TIME_FORMAT_DOCS,
  getStandardizedControls,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { legendSection, xAxisLabelRotation } from '../controls';
import { DEFAULT_STREAMGRAPH_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        ['x_axis'],
        ['time_grain_sqla'],
        ['groupby'],
        ['metric'],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'baseline_mode',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Baseline Algorithm'),
              default: DEFAULT_STREAMGRAPH_FORM_DATA.baselineMode,
              options: [
                ['wiggle', t('Wiggle (ThemeRiver)')],
                ['silhouette', t('Centered Silhouette')],
              ],
            },
          },
        ],
        [
          {
            name: 'series_order',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              clearable: false,
              label: t('Layer Ordering'),
              default: DEFAULT_STREAMGRAPH_FORM_DATA.seriesOrder,
              choices: [
                ['inside_out', t('Inside-Out (Classic Stream)')],
                ['total_desc', t('Total Volume Descending')],
                ['query', t('Query Order')],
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
              label: t('Max Layers (Top N)'),
              min: 3,
              max: 20,
              step: 1,
              default: DEFAULT_STREAMGRAPH_FORM_DATA.topN,
            },
          },
          {
            name: 'fill_opacity',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Stream Opacity'),
              min: 0.4,
              max: 1,
              step: 0.05,
              default: DEFAULT_STREAMGRAPH_FORM_DATA.fillOpacity,
            },
          },
        ],
        [
          {
            name: 'smoothness',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Curve Smoothness'),
              min: 0,
              max: 1,
              step: 0.05,
              default: DEFAULT_STREAMGRAPH_FORM_DATA.smoothness,
            },
          },
          {
            name: 'show_series_labels',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Inline Layer Labels'),
              default: DEFAULT_STREAMGRAPH_FORM_DATA.showSeriesLabels,
            },
          },
        ],
        ...legendSection,
        [
          {
            name: 'x_axis_time_format',
            config: {
              ...sharedControls.x_axis_time_format,
              default: 'smart_date',
              description: D3_TIME_FORMAT_DOCS,
            },
          },
        ],
        [xAxisLabelRotation],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  controlOverrides: {
    x_axis: {
      default: null,
      description: t(
        'Ordered time or stage dimension along the horizontal axis.',
      ),
    },
    groupby: {
      multi: true,
      label: t('Stream Categories'),
      description: t(
        'Dimension splitting total volume into flowing stream layers.',
      ),
    },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
