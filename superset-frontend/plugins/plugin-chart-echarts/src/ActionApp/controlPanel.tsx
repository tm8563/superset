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
  ControlPanelsContainerProps,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { DEFAULT_ACTION_APP_FORM_DATA } from './types';

const isDashboardActions = ({ controls }: ControlPanelsContainerProps) =>
  (controls?.action_mode?.value ?? 'dashboard_actions') === 'dashboard_actions';

const isEmbedMode = ({ controls }: ControlPanelsContainerProps) =>
  controls?.action_mode?.value === 'embed_url';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Power BI / Dashboard Context Integration'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Context Key Dimensions (optional)'),
              validators: [],
              description: t(
                'Columns passed from active dashboard filters or selected rows into the Action App form as prefilled keys.',
              ),
            },
          },
        ],
        [
          {
            name: 'metrics',
            config: {
              ...sharedControls.metrics,
              validators: [],
            },
          },
        ],
        ['adhoc_filters'],
      ],
    },
    sections.titleControls,
    {
      label: t('App Configuration & Writeback'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'action_mode',
            config: {
              type: 'SelectControl',
              renderTrigger: true,
              label: t('Action App Target'),
              default: DEFAULT_ACTION_APP_FORM_DATA.actionMode,
              choices: [
                ['dashboard_actions', t('Warehouse Action & Approval Form')],
                [
                  'project_codes',
                  t('Project Code Master Quick Editor (Admin)'),
                ],
                ['embed_url', t('Embedded Internal App (Safe URL)')],
              ],
            },
          },
        ],
        [
          {
            name: 'action_title',
            config: {
              type: 'TextControl',
              renderTrigger: true,
              label: t('App Header Title'),
              default: DEFAULT_ACTION_APP_FORM_DATA.actionTitle,
            },
          },
        ],
        [
          {
            name: 'action_app_key',
            config: {
              type: 'TextControl',
              renderTrigger: true,
              label: t('Warehouse Bucket Key'),
              default: DEFAULT_ACTION_APP_FORM_DATA.actionAppKey,
              visibility: isDashboardActions,
              description: t(
                'Alphanumeric identifier scoping submitted records in hsc_dashboard_action_record.',
              ),
            },
          },
        ],
        [
          {
            name: 'allow_viewer_write',
            config: {
              type: 'CheckboxControl',
              renderTrigger: true,
              label: t('Allow Signed-in Viewers To Submit'),
              default: DEFAULT_ACTION_APP_FORM_DATA.allowViewerWrite,
              visibility: isDashboardActions,
              description: t(
                'Enforced server-side from this saved chart params. When unchecked, only Editors and Admins can save.',
              ),
            },
          },
        ],
        [
          {
            name: 'custom_fields_json',
            config: {
              type: 'TextAreaControl',
              renderTrigger: true,
              label: t('Custom Form Fields JSON'),
              default: DEFAULT_ACTION_APP_FORM_DATA.customFieldsJson,
              visibility: isDashboardActions,
              description: t(
                'Optional JSON array: [{"name":"region","label":"Region","type":"select","options":["VTE","FUK"]}]',
              ),
            },
          },
        ],
        [
          {
            name: 'embed_url',
            config: {
              type: 'TextControl',
              renderTrigger: true,
              label: t('Safe Local or HTTPS App URL'),
              default: DEFAULT_ACTION_APP_FORM_DATA.embedUrl,
              visibility: isEmbedMode,
              description: t(
                'Accepts relative local routes (e.g. /homepage/project-codes) or HTTPS internal URLs only.',
              ),
            },
          },
        ],
      ],
    },
  ],
  controlOverrides: {
    groupby: { multi: true },
    metrics: { multi: true },
  },
};

export default config;
