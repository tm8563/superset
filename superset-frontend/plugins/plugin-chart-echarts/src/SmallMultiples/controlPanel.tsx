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
import { DEFAULT_SMALL_MULTIPLES_FORM_DATA } from './types';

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
              label: t('Facet Dimension (Small Multiple Panels)'),
              description: t(
                'Dimension splitting the layout into one repeated mini-chart tile per value.',
              ),
            },
          },
        ],
        [
          {
            name: 'x_axis',
            config: {
              ...sharedControls.x_axis,
              label: t('Within-Panel X-Axis'),
              default: null,
              validators: [],
              description: t(
                'Shared ordered dimension repeated inside every panel.',
              ),
            },
          },
        ],
        ['time_grain_sqla'],
        [
          {
            name: 'series_columns',
            config: {
              ...sharedControls.groupby,
              label: t('Sub-Series Split (optional)'),
              validators: [],
              description: t(
                'Optional dimension adding multiple lines/bars inside each trellis panel.',
              ),
            },
          },
        ],
        ['metric'],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Grid & Panel Options'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'sub_chart_type',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Panel Chart Type'),
              default: DEFAULT_SMALL_MULTIPLES_FORM_DATA.subChartType,
              options: [
                ['area', t('Area')],
                ['line', t('Line')],
                ['smooth_line', t('Smooth')],
                ['bar', t('Bar')],
              ],
            },
          },
        ],
        ['color_scheme'],
        [
          {
            name: 'columns_count',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Grid Columns'),
              min: 1,
              max: 4,
              step: 1,
              default: DEFAULT_SMALL_MULTIPLES_FORM_DATA.columnsCount,
            },
          },
          {
            name: 'max_panels',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Max Panels'),
              min: 2,
              max: 24,
              step: 1,
              default: DEFAULT_SMALL_MULTIPLES_FORM_DATA.maxPanels,
            },
          },
        ],
        [
          {
            name: 'panel_height_px',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Panel Height (px)'),
              min: 130,
              max: 320,
              step: 15,
              default: DEFAULT_SMALL_MULTIPLES_FORM_DATA.panelHeightPx,
            },
          },
        ],
        [
          {
            name: 'shared_y_scale',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Synchronize Shared Y-Axis Scale'),
              default: DEFAULT_SMALL_MULTIPLES_FORM_DATA.sharedYScale,
            },
          },
          {
            name: 'show_panel_summary',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Facet Total in Header'),
              default: DEFAULT_SMALL_MULTIPLES_FORM_DATA.showPanelSummary,
            },
          },
        ],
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
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  controlOverrides: {
    groupby: { multi: true },
    series_columns: { multi: true },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
