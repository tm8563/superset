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
import { DEFAULT_HEX_TILE_MAP_FORM_DATA } from './types';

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
              label: t('Region / Geo Entity Column'),
              multi: false,
              description: t(
                'State, prefecture, country, or category rendered as an equal-size hex tile.',
              ),
            },
          },
        ],
        [
          {
            name: 'metric',
            config: {
              ...sharedControls.metric,
              label: t('Color Metric'),
              validators: [],
              clearable: true,
            },
          },
        ],
        [
          {
            name: 'hex_col_column',
            config: {
              ...sharedControls.groupby,
              label: t('Explicit Grid Column Index (optional)'),
              multi: false,
              validators: [],
            },
          },
          {
            name: 'hex_row_column',
            config: {
              ...sharedControls.groupby,
              label: t('Explicit Grid Row Index (optional)'),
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
      label: t('Cartogram Options'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'layout_preset',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              clearable: false,
              label: t('Geographic Layout Preset'),
              default: DEFAULT_HEX_TILE_MAP_FORM_DATA.layoutPreset,
              choices: [
                ['auto_hex', t('Auto Honeycomb Grid (Any Regions)')],
                ['us_states', t('US States Cartogram (51)')],
                ['japan_prefectures', t('Japan Prefectures Cartogram (47)')],
                ['world_countries', t('World Countries Cartogram')],
              ],
            },
          },
        ],
        [
          {
            name: 'tile_shape',
            config: {
              type: 'RadioButtonControl',
              renderTrigger: true,
              label: t('Tile Geometry'),
              default: DEFAULT_HEX_TILE_MAP_FORM_DATA.tileShape,
              options: [
                ['hex_pointy', t('Hex (Pointy)')],
                ['hex_flat', t('Hex (Flat)')],
                ['square', t('Square Grid')],
              ],
            },
          },
        ],
        [
          {
            name: 'color_palette',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              clearable: false,
              label: t('Sequential Color Scale'),
              default: DEFAULT_HEX_TILE_MAP_FORM_DATA.colorPalette,
              choices: [
                ['blue', t('Cobalt Blue')],
                ['teal', t('Emerald Teal')],
                ['amber', t('Solar Amber')],
                ['violet', t('Indigo Violet')],
              ],
            },
          },
        ],
        [
          {
            name: 'show_tile_values',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Value Inside Tiles'),
              default: DEFAULT_HEX_TILE_MAP_FORM_DATA.showTileValues,
            },
          },
          {
            name: 'show_legend_bar',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Show Sequential Scale Bar'),
              default: DEFAULT_HEX_TILE_MAP_FORM_DATA.showLegendBar,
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
