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
import { ControlPanelConfig, sections } from '@superset-ui/chart-controls';
import { DEFAULT_QA_VISUAL_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Q&A Defaults'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'default_question',
            config: {
              type: 'TextControl',
              renderTrigger: true,
              label: t('Initial Saved Question (optional)'),
              default: DEFAULT_QA_VISUAL_FORM_DATA.defaultQuestion,
              description: t(
                'Natural-language question run automatically when the dashboard opens (supports English, Thai, Japanese).',
              ),
            },
          },
        ],
        [
          {
            name: 'use_ai_planner',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Use AI Studio LLM Planner When Available'),
              default: DEFAULT_QA_VISUAL_FORM_DATA.useAiPlanner,
            },
          },
        ],
        ['adhoc_filters'],
      ],
    },
    sections.titleControls,
    {
      label: t('Formatting'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
};

export default config;
