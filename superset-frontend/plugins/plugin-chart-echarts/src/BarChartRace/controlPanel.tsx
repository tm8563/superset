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
import { DEFAULT_BAR_CHART_RACE_FORM_DATA } from './types';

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
              label: t('Time / Stage Frame Axis'),
              default: null,
              description: t(
                'Ordered time or sequential stage column stepping the race forward frame by frame.',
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
              label: t('Competing Categories (Bars)'),
              description: t(
                'Categories that dynamically re-rank over each frame.',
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
      label: t('Animation & Ranking'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'top_n',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Top N Visible Bars'),
              min: 3,
              max: 25,
              step: 1,
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.topN,
            },
          },
          {
            name: 'step_duration_ms',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Base Frame Interval (ms)'),
              min: 400,
              max: 3000,
              step: 200,
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.stepDurationMs,
            },
          },
        ],
        [
          {
            name: 'cumulative_mode',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Accumulate Cumulative Running Total'),
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.cumulativeMode,
            },
          },
          {
            name: 'auto_play',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Auto-Play on Load'),
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.autoPlay,
            },
          },
        ],
        [
          {
            name: 'loop_playback',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Loop Race Continuously'),
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.loopPlayback,
            },
          },
          {
            name: 'show_values',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Animated Bar Value Labels'),
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.showValues,
            },
          },
        ],
        [
          {
            name: 'show_period_watermark',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Large Frame Watermark'),
              default: DEFAULT_BAR_CHART_RACE_FORM_DATA.showPeriodWatermark,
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
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
