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
import { DEFAULT_DOT_PLOT_FORM_DATA } from './types';

const isUnitStack = ({ controls }: ControlPanelsContainerProps) =>
  controls?.dot_plot_mode?.value === 'unit_stack';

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
              label: t('Categorical Axis'),
              description: t(
                'Categories distributed along the categorical axis.',
              ),
            },
          },
        ],
        [
          {
            name: 'series_columns',
            config: {
              ...sharedControls.groupby,
              label: t('Series Split (optional)'),
              validators: [],
              description: t(
                'Optional dimension splitting dots into colored comparison series inside each category.',
              ),
            },
          },
        ],
        ['metrics'],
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
            name: 'dot_plot_mode',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Dot Plot Style'),
              default: DEFAULT_DOT_PLOT_FORM_DATA.dotPlotMode,
              options: [
                ['comparison', t('Categorical Comparison')],
                ['unit_stack', t('Unit Dot Stack')],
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
              default: DEFAULT_DOT_PLOT_FORM_DATA.orientation,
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
            name: 'dot_size',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Dot Diameter'),
              min: 6,
              max: 24,
              step: 1,
              default: DEFAULT_DOT_PLOT_FORM_DATA.dotSize,
            },
          },
        ],
        [
          {
            name: 'show_stems',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Drop Stems'),
              default: DEFAULT_DOT_PLOT_FORM_DATA.showStems,
            },
          },
        ],
        [
          {
            name: 'show_mean_marker',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Mean Benchmark'),
              default: DEFAULT_DOT_PLOT_FORM_DATA.showMeanMarker,
            },
          },
        ],
        [
          {
            name: 'unit_value',
            config: {
              type: 'TextControl',
              renderTrigger: true,
              isFloat: true,
              label: t('Value Per Dot (auto if blank)'),
              visibility: isUnitStack,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
        [xAxisLabelRotation],
        [
          <ControlSubSectionHeader key="legend">
            {t('Legend')}
          </ControlSubSectionHeader>,
        ],
        ...legendSection.slice(1),
      ],
    },
  ],
  controlOverrides: {
    groupby: {
      multi: true,
    },
    metrics: {
      multi: true,
    },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metrics: getStandardizedControls().popAllMetrics(),
  }),
};

export default config;
