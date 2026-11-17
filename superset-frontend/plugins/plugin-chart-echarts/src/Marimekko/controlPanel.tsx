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
import { legendSection } from '../controls';
import { DEFAULT_MARIMEKKO_FORM_DATA } from './types';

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
              label: t('Column Dimension (Variable Width)'),
              default: null,
              description: t(
                'Dimension defining the horizontal columns whose width scales with column totals.',
              ),
            },
          },
        ],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Stack Segment Dimension'),
              description: t(
                'Dimension subdividing each column vertically into stacked tiles.',
              ),
            },
          },
        ],
        ['metric'],
        [
          {
            name: 'width_metric',
            config: {
              ...sharedControls.metric,
              label: t('Separate Width Metric (optional)'),
              validators: [],
              clearable: true,
              description: t(
                'Optional second metric governing column width independently of stacked height.',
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
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        ['color_scheme'],
        [
          {
            name: 'normalize_y',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('100% Stacked Height (Classic Mekko)'),
              default: DEFAULT_MARIMEKKO_FORM_DATA.normalizeY,
            },
          },
        ],
        [
          {
            name: 'top_n_columns',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Max Columns'),
              min: 3,
              max: 16,
              step: 1,
              default: DEFAULT_MARIMEKKO_FORM_DATA.topNColumns,
            },
          },
          {
            name: 'top_n_stacks',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Max Stack Segments'),
              min: 2,
              max: 15,
              step: 1,
              default: DEFAULT_MARIMEKKO_FORM_DATA.topNStacks,
            },
          },
        ],
        [
          {
            name: 'show_tile_labels',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Inside Tile % Labels'),
              default: DEFAULT_MARIMEKKO_FORM_DATA.showTileLabels,
            },
          },
          {
            name: 'show_column_headers',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Column Width Headers'),
              default: DEFAULT_MARIMEKKO_FORM_DATA.showColumnHeaders,
            },
          },
        ],
        [
          {
            name: 'tile_gap_px',
            config: {
              type: 'SliderControl',
              renderTrigger: true,
              label: t('Tile Gap (px)'),
              min: 0,
              max: 6,
              step: 1,
              default: DEFAULT_MARIMEKKO_FORM_DATA.tileGapPx,
            },
          },
        ],
        ...legendSection,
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
