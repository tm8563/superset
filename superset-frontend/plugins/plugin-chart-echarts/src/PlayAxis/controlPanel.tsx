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
import { DEFAULT_PLAY_AXIS_FORM_DATA } from './types';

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
              label: t('Playback Time / Sequence Column'),
              default: null,
              validators: [],
              description: t(
                'Ordered time or categorical sequence column stepped through during playback to cross-filter other charts.',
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
              label: t('Fallback Sequence Column (if X-Axis blank)'),
              multi: false,
              validators: [],
            },
          },
        ],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Playback Controls'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'step_duration_ms',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Step Interval (ms)'),
              min: 400,
              max: 5000,
              step: 200,
              default: DEFAULT_PLAY_AXIS_FORM_DATA.stepDurationMs,
            },
          },
        ],
        [
          {
            name: 'loop_playback',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Loop Playback'),
              default: DEFAULT_PLAY_AXIS_FORM_DATA.loopPlayback,
            },
          },
          {
            name: 'auto_play',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Auto-Start Playback'),
              default: DEFAULT_PLAY_AXIS_FORM_DATA.autoPlay,
            },
          },
        ],
        [
          {
            name: 'show_step_pills',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Quick Period Pills'),
              default: DEFAULT_PLAY_AXIS_FORM_DATA.showStepPills,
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
      ],
    },
  ],
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns().slice(0, 1),
  }),
};

export default config;
