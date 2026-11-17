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
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, useTheme } from '@apache-superset/core/theme';
import { SupersetClient } from '@superset-ui/core';
import { readFiniteNumber } from '../utils/categoricalChart';
import { isValidSafeAppEmbedUrl } from './transformProps';
import { ActionAppTransformedProps } from './types';

interface ActionRecord {
  id: number;
  record_key: string;
  title: string;
  status: string;
  assignee: string;
  numeric_value: number | null;
  notes: string;
  payload_json: Record<string, unknown>;
  updated_by: string;
  updated_at: string;
}

interface ProjectCodeRecord {
  prefix3: string;
  cost_class: string;
  name_en?: string;
  meaning?: string;
  note?: string;
  is_active: boolean;
  sort_order?: number | null;
  updated_by?: string;
}

const Shell = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  box-sizing: border-box;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorFillAlter};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  flex-shrink: 0;
`;

const Grid = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(240px, 44%) 1fr;
  gap: 10px;
  overflow: hidden;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
    overflow: auto;
  }
`;

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  background: ${({ theme }) => theme.colorBgElevated};
  overflow: auto;
  scrollbar-width: thin;
`;

const FieldInput = styled.input`
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgContainer};
  color: ${({ theme }) => theme.colorText};
  font-size: 12.5px;
`;

const FieldSelect = styled.select`
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgContainer};
  color: ${({ theme }) => theme.colorText};
  font-size: 12.5px;
`;

const FieldTextarea = styled.textarea`
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  min-height: 54px;
  resize: vertical;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  border: 1px solid ${({ theme }) => theme.colorBorder};
  background: ${({ theme }) => theme.colorBgContainer};
  color: ${({ theme }) => theme.colorText};
  font-size: 12.5px;
`;

const SubmitBtn = styled.button`
  padding: 7px 14px;
  border: 0;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorPrimary};
  color: ${({ theme }) => theme.colorWhite};
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const RecordCard = styled.div`
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.borderRadiusSM}px;
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  background: ${({ theme }) => theme.colorBgContainer};
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const StatusPill = styled.span<{ $status: string }>`
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: ${({ theme, $status }) =>
    $status === 'Approved'
      ? theme.colorSuccessBg
      : $status === 'Action Required'
        ? theme.colorErrorBg
        : theme.colorInfoBg};
  color: ${({ theme, $status }) =>
    $status === 'Approved'
      ? theme.colorSuccessText
      : $status === 'Action Required'
        ? theme.colorErrorText
        : theme.colorInfoText};
`;

const STATUS_OPTIONS = [
  'Open',
  'In Review',
  'Approved',
  'Action Required',
  'Closed',
];

export default function ActionApp(props: ActionAppTransformedProps) {
  const {
    width,
    height,
    sliceId,
    dashboardId,
    data,
    groupbyColumns,
    metricLabels,
    actionMode,
    actionAppKey,
    actionTitle,
    customFields,
    embedUrl,
  } = props;
  const theme = useTheme();

  const [records, setRecords] = useState<ActionRecord[]>([]);
  const [pjRows, setPjRows] = useState<ProjectCodeRecord[]>([]);
  const [canWrite, setCanWrite] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Dashboard Actions form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [recordKey, setRecordKey] = useState('');
  const [title, setTitle] = useState('');
  const [statusVal, setStatusVal] = useState('Open');
  const [assignee, setAssignee] = useState('');
  const [numericValue, setNumericValue] = useState('');
  const [notes, setNotes] = useState('');
  const [extraPayload, setExtraPayload] = useState<Record<string, string>>({});

  // Project Code quick editor state
  const [pjPrefix, setPjPrefix] = useState('');
  const [pjCostClass, setPjCostClass] = useState('直接工数');
  const [pjNameEn, setPjNameEn] = useState('');
  const [pjNote, setPjNote] = useState('');

  const loadRecords = useCallback(async () => {
    if (actionMode === 'embed_url') return;
    setErrorMsg('');
    try {
      const qs =
        actionMode === 'project_codes'
          ? 'target=project_codes'
          : `target=dashboard_actions&app_key=${encodeURIComponent(actionAppKey)}`;
      const res = await SupersetClient.get({
        endpoint: `/hsc/action-app/records?${qs}`,
      });
      const json = res.json as {
        records: any[];
        can_write?: boolean;
        is_admin?: boolean;
      };
      if (actionMode === 'project_codes') {
        setPjRows(json.records ?? []);
        setCanWrite(Boolean(json.is_admin));
      } else {
        setRecords(json.records ?? []);
        setCanWrite(Boolean(json.can_write || props.allowViewerWrite));
      }
    } catch (err: any) {
      setErrorMsg(
        String(err?.body?.message || err?.message || t('Access restricted.')),
      );
      setCanWrite(false);
    }
  }, [actionMode, actionAppKey, props.allowViewerWrite]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  // Auto-prefill from first filtered context row when available
  const contextRow = data[0];
  const applyContextRow = () => {
    if (!contextRow) return;
    const keyParts = groupbyColumns
      .map(col => String(contextRow[col] ?? ''))
      .filter(Boolean);
    if (keyParts.length) {
      setRecordKey(keyParts.join(' / '));
      if (!title) setTitle(keyParts.join(' · '));
      if (actionMode === 'project_codes') {
        const prefixMatch = keyParts[0].slice(0, 3).toUpperCase();
        if (/^[A-Z]{3}$/.test(prefixMatch)) setPjPrefix(prefixMatch);
      }
    }
    if (metricLabels.length) {
      const v = readFiniteNumber(contextRow[metricLabels[0]]);
      if (v !== undefined) setNumericValue(String(v));
    }
  };

  if (actionMode === 'embed_url') {
    const valid = isValidSafeAppEmbedUrl(embedUrl);
    if (!valid) {
      return (
        <Shell $width={width} $height={height}>
          <Header>
            <strong>{actionTitle}</strong>
          </Header>
          <div
            style={{
              margin: 'auto',
              fontSize: 12.5,
              color: theme.colorErrorText,
            }}
          >
            {t(
              'Enter a valid relative path (starting with /) or https:// internal URL.',
            )}
          </div>
        </Shell>
      );
    }
    const sep = embedUrl.includes('?') ? '&' : '?';
    const ctxParams = new URLSearchParams();
    if (dashboardId) ctxParams.set('dashboard_id', String(dashboardId));
    if (contextRow && groupbyColumns[0]) {
      ctxParams.set('context', String(contextRow[groupbyColumns[0]] ?? ''));
    }
    const qs = ctxParams.toString();
    const finalSrc = qs ? `${embedUrl}${sep}${qs}` : embedUrl;
    return (
      <Shell $width={width} $height={height} data-test="action-app-embed">
        <iframe
          title={actionTitle}
          src={finalSrc}
          sandbox="allow-same-origin allow-forms allow-scripts"
          style={{
            width: '100%',
            height: '100%',
            border: `1px solid ${theme.colorBorderSecondary}`,
            borderRadius: theme.borderRadius,
          }}
        />
      </Shell>
    );
  }

  const handleActionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await SupersetClient.post({
        endpoint: '/hsc/action-app/save',
        jsonPayload: {
          target: 'dashboard_actions',
          id: editingId,
          app_key: actionAppKey,
          dashboard_id: dashboardId,
          slice_id: sliceId,
          record_key: recordKey,
          title,
          status: statusVal,
          assignee,
          numeric_value: numericValue === '' ? null : Number(numericValue),
          notes,
          payload_json: extraPayload,
        },
      });
      setStatusMsg(
        editingId
          ? t('Record updated in warehouse.')
          : t('Record saved to warehouse.'),
      );
      setEditingId(null);
      setTitle('');
      setNotes('');
      await loadRecords();
    } catch (err: any) {
      setErrorMsg(
        String(err?.body?.message || err?.message || t('Save failed.')),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleProjectCodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await SupersetClient.post({
        endpoint: '/hsc/action-app/save',
        jsonPayload: {
          target: 'project_codes',
          mode: pjRows.some(r => r.prefix3 === pjPrefix.toUpperCase())
            ? 'edit'
            : 'create',
          prefix3: pjPrefix.toUpperCase(),
          cost_class: pjCostClass,
          name_en: pjNameEn,
          note: pjNote,
          is_active: true,
        },
      });
      setStatusMsg(
        t('Saved %s and refreshed reporting views.', pjPrefix.toUpperCase()),
      );
      await loadRecords();
    } catch (err: any) {
      setErrorMsg(
        String(err?.body?.message || err?.message || t('Save failed.')),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell $width={width} $height={height} data-test="action-app">
      <Header>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>{actionTitle}</strong>
          <span style={{ fontSize: 11, color: theme.colorTextSecondary }}>
            {actionMode === 'project_codes' ? 'mh.ref_pj_prefix' : actionAppKey}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {contextRow && (
            <button
              type="button"
              onClick={applyContextRow}
              style={{
                padding: '2px 8px',
                fontSize: 11.5,
                border: `1px solid ${theme.colorBorder}`,
                background: theme.colorBgContainer,
                color: theme.colorText,
                borderRadius: theme.borderRadiusSM,
                cursor: 'pointer',
              }}
            >
              {t('Prefill from Filter Context')}
            </button>
          )}
          <output style={{ fontSize: 11.5, color: theme.colorSuccessText }}>
            {statusMsg}
          </output>
        </div>
      </Header>

      {errorMsg && (
        <output style={{ fontSize: 12, color: theme.colorErrorText }}>
          {errorMsg}
        </output>
      )}

      {actionMode === 'project_codes' ? (
        <Grid>
          <Panel>
            <form
              onSubmit={handleProjectCodeSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            >
              <label style={{ fontSize: 12 }}>
                {t('3-Letter Prefix')}
                <FieldInput
                  value={pjPrefix}
                  maxLength={3}
                  placeholder="COS"
                  onChange={e => setPjPrefix(e.target.value.toUpperCase())}
                  required
                />
              </label>
              <label style={{ fontSize: 12 }}>
                {t('Cost Class')}
                <FieldSelect
                  value={pjCostClass}
                  onChange={e => setPjCostClass(e.target.value)}
                >
                  <option value="直接工数">直接工数 (Direct)</option>
                  <option value="間接工数">間接工数 (Indirect)</option>
                </FieldSelect>
              </label>
              <label style={{ fontSize: 12 }}>
                {t('English Label')}
                <FieldInput
                  value={pjNameEn}
                  onChange={e => setPjNameEn(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 12 }}>
                {t('Note')}
                <FieldInput
                  value={pjNote}
                  onChange={e => setPjNote(e.target.value)}
                />
              </label>
              <SubmitBtn type="submit" disabled={!canWrite || saving}>
                {saving ? t('Saving...') : t('Update Warehouse Master')}
              </SubmitBtn>
            </form>
          </Panel>
          <Panel>
            <strong style={{ fontSize: 12.5 }}>
              {t('Existing Prefixes')} ({pjRows.length})
            </strong>
            {pjRows.map(row => (
              <RecordCard
                key={row.prefix3}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setPjPrefix(row.prefix3);
                  setPjCostClass(row.cost_class);
                  setPjNameEn(row.name_en || '');
                  setPjNote(row.note || '');
                }}
              >
                <div
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <strong>{row.prefix3}</strong>
                  <span style={{ fontSize: 11.5 }}>{row.cost_class}</span>
                </div>
                {row.name_en && (
                  <div
                    style={{ fontSize: 11.5, color: theme.colorTextSecondary }}
                  >
                    {row.name_en}
                  </div>
                )}
              </RecordCard>
            ))}
          </Panel>
        </Grid>
      ) : (
        <Grid>
          <Panel>
            <form
              onSubmit={handleActionSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            >
              <label style={{ fontSize: 12 }}>
                {t('Action Title')}
                <FieldInput
                  value={title}
                  placeholder={t('e.g. Budget Variance Sign-off')}
                  onChange={e => setTitle(e.target.value)}
                  required
                />
              </label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 6,
                }}
              >
                <label style={{ fontSize: 12 }}>
                  {t('Context Key')}
                  <FieldInput
                    value={recordKey}
                    placeholder={t('Dept / Project')}
                    onChange={e => setRecordKey(e.target.value)}
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  {t('Status')}
                  <FieldSelect
                    value={statusVal}
                    onChange={e => setStatusVal(e.target.value)}
                  >
                    {STATUS_OPTIONS.map(s => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </FieldSelect>
                </label>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 6,
                }}
              >
                <label style={{ fontSize: 12 }}>
                  {t('Owner / Assignee')}
                  <FieldInput
                    value={assignee}
                    onChange={e => setAssignee(e.target.value)}
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  {t('Target / Value')}
                  <FieldInput
                    type="number"
                    step="any"
                    value={numericValue}
                    onChange={e => setNumericValue(e.target.value)}
                  />
                </label>
              </div>
              {customFields.map(field => (
                <label key={field.name} style={{ fontSize: 12 }}>
                  {field.label}
                  {field.type === 'select' && field.options?.length ? (
                    <FieldSelect
                      value={extraPayload[field.name] ?? ''}
                      onChange={e =>
                        setExtraPayload(prev => ({
                          ...prev,
                          [field.name]: e.target.value,
                        }))
                      }
                    >
                      <option value="">{t('-- Select --')}</option>
                      {field.options.map(opt => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </FieldSelect>
                  ) : (
                    <FieldInput
                      type={field.type === 'number' ? 'number' : 'text'}
                      value={extraPayload[field.name] ?? ''}
                      onChange={e =>
                        setExtraPayload(prev => ({
                          ...prev,
                          [field.name]: e.target.value,
                        }))
                      }
                    />
                  )}
                </label>
              ))}
              <label style={{ fontSize: 12 }}>
                {t('Notes')}
                <FieldTextarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                />
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <SubmitBtn type="submit" disabled={!canWrite || saving}>
                  {saving
                    ? t('Saving...')
                    : editingId
                      ? t('Update Entry')
                      : t('Submit To Warehouse')}
                </SubmitBtn>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setTitle('');
                      setNotes('');
                    }}
                    style={{
                      padding: '7px 10px',
                      border: `1px solid ${theme.colorBorder}`,
                      background: 'transparent',
                      color: theme.colorText,
                      borderRadius: theme.borderRadius,
                      cursor: 'pointer',
                    }}
                  >
                    {t('Cancel')}
                  </button>
                )}
              </div>
            </form>
          </Panel>

          <Panel>
            <strong style={{ fontSize: 12.5 }}>
              {t('Saved Records')} ({records.length})
            </strong>
            {records.length === 0 ? (
              <div style={{ fontSize: 12, color: theme.colorTextSecondary }}>
                {t('No submitted entries yet for this app bucket.')}
              </div>
            ) : (
              records.map(rec => (
                <RecordCard key={rec.id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <strong style={{ fontSize: 12.5 }}>{rec.title}</strong>
                    <StatusPill $status={rec.status}>{rec.status}</StatusPill>
                  </div>
                  <div
                    style={{ fontSize: 11.5, color: theme.colorTextSecondary }}
                  >
                    {[
                      rec.record_key,
                      rec.assignee,
                      rec.numeric_value !== null
                        ? String(rec.numeric_value)
                        : '',
                      rec.updated_by,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {rec.notes && <div style={{ fontSize: 12 }}>{rec.notes}</div>}
                  {canWrite && (
                    <div style={{ display: 'flex', gap: 10, fontSize: 11.5 }}>
                      <button
                        type="button"
                        style={{
                          border: 0,
                          background: 'transparent',
                          color: theme.colorPrimary,
                          padding: 0,
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          setEditingId(rec.id);
                          setTitle(rec.title);
                          setRecordKey(rec.record_key);
                          setStatusVal(rec.status);
                          setAssignee(rec.assignee);
                          setNumericValue(
                            rec.numeric_value !== null
                              ? String(rec.numeric_value)
                              : '',
                          );
                          setNotes(rec.notes);
                        }}
                      >
                        {t('Edit')}
                      </button>
                      <button
                        type="button"
                        style={{
                          border: 0,
                          background: 'transparent',
                          color: theme.colorErrorText,
                          padding: 0,
                          cursor: 'pointer',
                        }}
                        onClick={async () => {
                          await SupersetClient.post({
                            endpoint: '/hsc/action-app/delete',
                            jsonPayload: {
                              target: 'dashboard_actions',
                              app_key: actionAppKey,
                              id: rec.id,
                            },
                          });
                          await loadRecords();
                        }}
                      >
                        {t('Delete')}
                      </button>
                    </div>
                  )}
                </RecordCard>
              ))
            )}
          </Panel>
        </Grid>
      )}
    </Shell>
  );
}
