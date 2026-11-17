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
} from '@superset-ui/chart-controls';
import {
  legendSection,
  showValueControl,
  xAxisLabelRotation,
} from '../controls';
import { DEFAULT_PARETO_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        ['groupby'],
        ['metric'],
        ['adhoc_filters'],
        ['row_limit'],
        [
          {
            name: 'sort_desc',
            config: {
              type: 'CheckboxControl',
              label: t('Sort bars descending'),
              renderTrigger: false,
              default: DEFAULT_PARETO_FORM_DATA.sortDesc,
              description: t(
                'Orders categories from highest contributor to lowest before accumulating percentage.',
              ),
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
        ['color_scheme'],
        [
          {
            name: 'color_by_category',
            config: {
              type: 'CheckboxControl',
              label: t('Color bars by category'),
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.colorByCategory,
            },
          },
        ],
        [showValueControl],
        [
          {
            name: 'show_cumulative_labels',
            config: {
              type: 'CheckboxControl',
              label: t('Show cumulative % labels'),
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.showCumulativeLabels,
            },
          },
        ],
        [
          <ControlSubSectionHeader>
            {t('80/20 Threshold')}
          </ControlSubSectionHeader>,
        ],
        [
          {
            name: 'show_threshold_line',
            config: {
              type: 'CheckboxControl',
              label: t('Show cumulative threshold line'),
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.showThresholdLine,
            },
          },
        ],
        [
          {
            name: 'threshold_value',
            config: {
              type: 'TextControl',
              label: t('Threshold (%)'),
              isFloat: true,
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.thresholdValue,
              description: t('Target cumulative percentage (commonly 80%).'),
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                Boolean(controls?.show_threshold_line?.value),
            },
          },
        ],
        [
          {
            name: 'threshold_color',
            config: {
              type: 'ColorPickerControl',
              label: t('Threshold line color'),
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.thresholdColor,
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                Boolean(controls?.show_threshold_line?.value),
            },
          },
        ],
        ...legendSection,
        [
          <ControlSubSectionHeader>
            {t('Axes & Format')}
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
              label: t('Primary Y-Axis Title'),
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.yAxisTitle,
            },
          },
        ],
        [
          {
            name: 'y2_axis_title',
            config: {
              type: 'TextControl',
              label: t('Cumulative Y-Axis Title'),
              renderTrigger: true,
              default: DEFAULT_PARETO_FORM_DATA.y2AxisTitle,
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
