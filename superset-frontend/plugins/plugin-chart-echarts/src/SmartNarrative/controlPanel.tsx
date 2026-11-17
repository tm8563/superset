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
import { DEFAULT_SMART_NARRATIVE_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'x_axis',
            config: {
              ...sharedControls.x_axis,
              label: t('Time / Trend Axis (optional)'),
              default: null,
              validators: [],
              description: t(
                'Optional chronological dimension enabling automatic trend delta narration.',
              ),
            },
          },
        ],
        ['time_grain_sqla'],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Driver Dimensions'),
              validators: [],
              description: t(
                'Dimensions analyzed for leaders, concentration share, and statistical outliers.',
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
      label: t('Narrative Settings'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'narrative_lang',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              clearable: false,
              label: t('Default Language'),
              default: DEFAULT_SMART_NARRATIVE_FORM_DATA.narrativeLang,
              choices: [
                ['en', 'English'],
                ['th', 'ไทย (Thai)'],
                ['ja', '日本語 (Japanese)'],
              ],
            },
          },
        ],
        [
          {
            name: 'max_bullets',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Max Insight Takeaways'),
              min: 1,
              max: 8,
              step: 1,
              default: DEFAULT_SMART_NARRATIVE_FORM_DATA.maxBullets,
            },
          },
        ],
        [
          {
            name: 'show_headline',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Executive Headline Banner'),
              default: DEFAULT_SMART_NARRATIVE_FORM_DATA.showHeadline,
            },
          },
          {
            name: 'show_kpis',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Summary KPI Strip'),
              default: DEFAULT_SMART_NARRATIVE_FORM_DATA.showKpis,
            },
          },
        ],
        [
          {
            name: 'custom_intro',
            config: {
              type: 'TextControl',
              renderTrigger: true,
              label: t('Custom Narrative Lead-in (optional)'),
              default: DEFAULT_SMART_NARRATIVE_FORM_DATA.customIntro,
            },
          },
        ],
        ['color_scheme'],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  controlOverrides: {
    groupby: { multi: true },
    metrics: { multi: true },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metrics: getStandardizedControls().popAllMetrics(),
  }),
};

export default config;
