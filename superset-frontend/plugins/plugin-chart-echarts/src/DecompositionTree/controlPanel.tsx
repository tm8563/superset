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
import { DEFAULT_DECOMPOSITION_TREE_FORM_DATA } from './types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        ['metric'],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Explain By Dimensions'),
              description: t(
                'Candidate root-cause dimensions available when expanding any branch manually or via AI Split.',
              ),
            },
          },
        ],
        ['adhoc_filters'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Decomposition Options'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'auto_ai_mode',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('AI Split Preference'),
              default: DEFAULT_DECOMPOSITION_TREE_FORM_DATA.autoAiMode,
              options: [
                ['high', t('Highest Value Driver')],
                ['low', t('Lowest Value Driver')],
              ],
            },
          },
        ],
        [
          {
            name: 'default_levels',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Initial Auto-Expanded Levels'),
              min: 0,
              max: 4,
              step: 1,
              default: DEFAULT_DECOMPOSITION_TREE_FORM_DATA.defaultLevels,
            },
          },
        ],
        [
          {
            name: 'top_per_level',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Branches Shown Per Level'),
              min: 3,
              max: 20,
              step: 1,
              default: DEFAULT_DECOMPOSITION_TREE_FORM_DATA.topPerLevel,
            },
          },
        ],
        ['y_axis_format'],
        ['currency_format'],
      ],
    },
  ],
  controlOverrides: {
    groupby: {
      multi: true,
    },
  },
  formDataOverrides: formData => ({
    ...formData,
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
