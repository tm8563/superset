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
import { DEFAULT_VIOLIN_PLOT_FORM_DATA } from './types';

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
                'Dimension grouping samples into one density violin per category.',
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
                'Optional detail dimension producing multiple sample values per category for KDE density estimation.',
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
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.orientation,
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
            name: 'violin_width_pct',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Violin Width (%)'),
              min: 30,
              max: 90,
              step: 2,
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.violinWidthPct,
            },
          },
          {
            name: 'violin_opacity',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Fill Opacity'),
              min: 0.15,
              max: 0.9,
              step: 0.05,
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.violinOpacity,
            },
          },
        ],
        [
          {
            name: 'bandwidth_factor',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('KDE Smoothing Bandwidth'),
              min: 0.4,
              max: 2.2,
              step: 0.1,
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.bandwidthFactor,
            },
          },
        ],
        [
          {
            name: 'show_box_overlay',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Inner IQR Box & Whiskers'),
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.showBoxOverlay,
            },
          },
          {
            name: 'show_outliers',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Outlier Points'),
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.showOutliers,
            },
          },
        ],
        [
          {
            name: 'show_median_marker',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Median Marker'),
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.showMedianMarker,
            },
          },
          {
            name: 'show_mean_marker',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Mean Diamond'),
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.showMeanMarker,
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
              default: DEFAULT_VIOLIN_PLOT_FORM_DATA.yAxisTitle,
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
