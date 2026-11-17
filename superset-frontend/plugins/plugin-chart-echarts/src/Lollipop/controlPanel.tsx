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
  showValueControl,
  xAxisLabelRotation,
} from '../controls';
import { OrientationType } from '../Timeseries/types';
import { DEFAULT_LOLLIPOP_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        ['groupby'],
        ['metric'],
        [
          {
            name: 'size_metric',
            config: {
              ...sharedControls.metric,
              label: t('Head Size Metric (optional)'),
              validators: [],
              clearable: true,
              description: t(
                'Optional second metric scaling each lollipop circle diameter.',
              ),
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
              default: DEFAULT_LOLLIPOP_FORM_DATA.sortBy,
              choices: [
                ['value_desc', t('Metric descending')],
                ['value_asc', t('Metric ascending')],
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
        [
          {
            name: 'orientation',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Orientation'),
              default: DEFAULT_LOLLIPOP_FORM_DATA.orientation,
              options: [
                [OrientationType.Horizontal, t('Horizontal')],
                [OrientationType.Vertical, t('Vertical')],
              ],
            },
          },
        ],
        ['color_scheme'],
        [
          {
            name: 'color_by_category',
            config: {
              type: 'CheckboxControl',
              label: t('Color by category'),
              renderTrigger: true,
              default: DEFAULT_LOLLIPOP_FORM_DATA.colorByCategory,
            },
          },
        ],
        [
          {
            name: 'stem_width',
            config: {
              type: 'SliderControl',
              label: t('Stem Width'),
              renderTrigger: true,
              min: 1,
              max: 8,
              step: 0.5,
              default: DEFAULT_LOLLIPOP_FORM_DATA.stemWidth,
            },
          },
          {
            name: 'head_size',
            config: {
              type: 'SliderControl',
              label: t('Circle Diameter'),
              renderTrigger: true,
              min: 6,
              max: 24,
              step: 1,
              default: DEFAULT_LOLLIPOP_FORM_DATA.headSize,
            },
          },
        ],
        [showValueControl],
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
              default: DEFAULT_LOLLIPOP_FORM_DATA.yAxisTitle,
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
