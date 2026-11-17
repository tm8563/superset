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
import { DEFAULT_BUMP_FORM_DATA } from './types';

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
              label: t('Step / Time Axis (X)'),
              description: t(
                'Ordered column (date, quarter, month, stage) across which entities change rank.',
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
              label: t('Ranked Entity Dimension'),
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
        ['color_scheme'],
        [
          {
            name: 'rank_order',
            config: {
              type: 'SelectControl',
              label: t('Rank #1 Meaning'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_BUMP_FORM_DATA.rankOrder,
              choices: [
                ['desc', t('Highest value is Rank 1')],
                ['asc', t('Lowest value is Rank 1')],
              ],
            },
          },
          {
            name: 'tie_method',
            config: {
              type: 'SelectControl',
              label: t('Tie Breaking'),
              clearable: false,
              renderTrigger: true,
              default: DEFAULT_BUMP_FORM_DATA.tieMethod,
              choices: [
                ['competition', t('Standard competition (1, 1, 3)')],
                ['dense', t('Dense rank (1, 1, 2)')],
              ],
            },
          },
        ],
        [
          {
            name: 'top_n',
            config: {
              type: 'TextControl',
              label: t('Limit Top N Entities (optional)'),
              isInt: true,
              renderTrigger: true,
              default: '',
              description: t(
                'Retain only the top N best-ranked entities to prevent spaghetti clutter.',
              ),
            },
          },
        ],
        [
          {
            name: 'smooth_curves',
            config: {
              type: 'CheckboxControl',
              label: t('Smooth Rank Curves'),
              renderTrigger: true,
              default: DEFAULT_BUMP_FORM_DATA.smoothCurves,
            },
          },
        ],
        [
          {
            name: 'show_rank_in_marker',
            config: {
              type: 'CheckboxControl',
              label: t('Show Rank Inside Circle'),
              renderTrigger: true,
              default: DEFAULT_BUMP_FORM_DATA.showRankInMarker,
            },
          },
          {
            name: 'show_end_labels',
            config: {
              type: 'CheckboxControl',
              label: t('Show End Labels'),
              renderTrigger: true,
              default: DEFAULT_BUMP_FORM_DATA.showEndLabels,
            },
          },
        ],
        [
          {
            name: 'line_width',
            config: {
              type: 'SliderControl',
              label: t('Line Width'),
              renderTrigger: true,
              min: 1,
              max: 8,
              step: 0.5,
              default: DEFAULT_BUMP_FORM_DATA.lineWidth,
            },
          },
          {
            name: 'marker_size',
            config: {
              type: 'SliderControl',
              label: t('Marker Size'),
              renderTrigger: true,
              min: 8,
              max: 30,
              step: 1,
              default: DEFAULT_BUMP_FORM_DATA.markerSize,
            },
          },
        ],
        ...legendSection,
        [
          <ControlSubSectionHeader>
            {t('Format & X Axis')}
          </ControlSubSectionHeader>,
        ],
        ['y_axis_format'],
        ['currency_format'],
        [xAxisLabelRotation],
      ],
    },
  ],
  formDataOverrides: formData => ({
    ...formData,
    x_axis: getStandardizedControls().shiftColumn(),
    groupby: getStandardizedControls().popAllColumns(),
    metric: getStandardizedControls().shiftMetric(),
  }),
};

export default config;
