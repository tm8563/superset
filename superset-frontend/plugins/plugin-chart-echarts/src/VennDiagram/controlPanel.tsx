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
  getStandardizedControls,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { DEFAULT_VENN_FORM_DATA } from './types';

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
              label: t('Set Membership Column'),
              multi: false,
              description: t(
                'Dimension identifying sets (e.g. "Sales", "Marketing", or pre-joined overlap labels like "A & B").',
              ),
            },
          },
        ],
        [
          {
            name: 'entity_column',
            config: {
              ...sharedControls.groupby,
              label: t('Entity ID Column (for automatic co-occurrence)'),
              multi: false,
              validators: [],
              description: t(
                'Optional shared entity column (e.g. Customer ID, Project Code, Employee ID) to compute true set intersections and Jaccard similarity automatically.',
              ),
            },
          },
        ],
        [
          {
            name: 'metric',
            config: {
              ...sharedControls.metric,
              label: t('Size / Weight Metric (optional)'),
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
      label: t('Venn Options'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'circle_opacity',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Circle Translucent Opacity'),
              min: 0.2,
              max: 0.75,
              step: 0.05,
              default: DEFAULT_VENN_FORM_DATA.circleOpacity,
            },
          },
        ],
        [
          {
            name: 'show_region_values',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Region Counts Inside Diagram'),
              default: DEFAULT_VENN_FORM_DATA.showRegionValues,
            },
          },
          {
            name: 'show_summary_table',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Intersection Breakdown Panel'),
              default: DEFAULT_VENN_FORM_DATA.showSummaryTable,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns().slice(0, 1),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
