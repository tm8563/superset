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
import { css, useTheme } from '@apache-superset/core/theme';
import { useEffect, useState } from 'react';
import {
  type AdminProvider,
  type AdminProviderInput,
  type ApiFormat,
  createAdminProvider,
  deleteAdminProvider,
  discoverAdminProviderModels,
  errorMessage,
  getAdminProviders,
  testAdminProvider,
  updateAdminProvider,
} from './api';
import { createStudioStyles, getStudioPalette } from './themeTokens';

const EXTRA_CAPABILITIES = [
  { id: 'vision', label: 'Vision' },
  { id: 'code', label: 'Code' },
  { id: 'search', label: 'Search' },
  { id: 'structured_output', label: 'Structured output' },
] as const;

const EFFORT_TIERS = ['low', 'medium', 'high', 'max'] as const;

function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}) {
  const p = getStudioPalette(useTheme());
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      css={css`
        width: 34px;
        height: 19px;
        flex: 0 0 auto;
        padding: 2px;
        border: 1px solid ${checked ? p.primary : p.borderControl};
        border-radius: 999px;
        background: ${checked ? p.primary : p.surfaceSubtle};
        cursor: pointer;

        &:disabled {
          cursor: not-allowed;
          opacity: 0.55;
        }
        &:focus-visible {
          outline: 2px solid ${p.primary};
          outline-offset: 2px;
        }
      `}
    >
      <i
        css={css`
          display: block;
          width: 13px;
          height: 13px;
          border-radius: 50%;
          background: ${checked ? p.textLightSolid : p.textSecondary};
          transform: translateX(${checked ? '15px' : '0'});
          @media (prefers-reduced-motion: no-preference) {
            transition: transform 0.12s ease;
          }
        `}
      />
    </button>
  );
}

type FormState = {
  label: string;
  apiFormat: ApiFormat;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  modelsText: string;
  capabilities: string[];
  effortLevels: string[];
  effortParam: string;
  enabled: boolean;
};

const API_FORMAT_OPTIONS: Array<{
  value: ApiFormat;
  label: string;
  hint: string;
  baseUrl: string;
  modelPlaceholder: string;
}> = [
  {
    value: 'openai',
    label: 'OpenAI-compatible',
    hint: 'OpenAI, Ollama, OpenRouter, Groq, Mistral, DeepSeek, vLLM, LM Studio',
    baseUrl: 'https://api.openai.com/v1',
    modelPlaceholder: 'gpt-4.1-mini',
  },
  {
    value: 'anthropic',
    label: 'Anthropic (Claude)',
    hint: 'Claude models through the Messages API',
    baseUrl: 'https://api.anthropic.com/v1',
    modelPlaceholder: 'claude-sonnet-4-5',
  },
  {
    value: 'gemini',
    label: 'Google Gemini',
    hint: 'Gemini models through generateContent',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    modelPlaceholder: 'gemini-2.5-flash',
  },
  {
    value: 'azure',
    label: 'Azure OpenAI',
    hint: 'Azure OpenAI deployment URL (?api-version=...) using api-key header',
    baseUrl:
      'https://YOUR-RESOURCE.openai.azure.com/openai/deployments/YOUR-DEPLOYMENT?api-version=2024-10-21',
    modelPlaceholder: 'gpt-4o',
  },
];

const emptyForm: FormState = {
  label: '',
  apiFormat: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  defaultModel: '',
  modelsText: '',
  capabilities: [],
  effortLevels: [],
  effortParam: '',
  enabled: true,
};

function formFromProvider(provider: AdminProvider): FormState {
  return {
    label: provider.label,
    apiFormat: provider.api_format ?? 'openai',
    baseUrl: provider.base_url,
    apiKey: '',
    defaultModel: provider.default_model ?? '',
    modelsText: provider.models.join(', '),
    capabilities: provider.capabilities.filter(item => item !== 'chat'),
    effortLevels: provider.effort_levels ?? [],
    effortParam: provider.effort_param ?? '',
    enabled: provider.enabled,
  };
}

function toPayload(form: FormState): AdminProviderInput {
  return {
    label: form.label.trim(),
    api_format: form.apiFormat,
    base_url: form.baseUrl.trim(),
    api_key: form.apiKey.trim() || undefined,
    default_model: form.defaultModel.trim() || undefined,
    models: form.modelsText
      .split(/[,\n]/)
      .map(item => item.trim())
      .filter(Boolean),
    capabilities: ['chat', ...form.capabilities],
    effort_levels: form.effortLevels,
    effort_param: form.effortLevels.length
      ? form.effortParam.trim() || undefined
      : undefined,
    enabled: form.enabled,
  };
}

export default function ProviderAdmin({
  onChanged,
}: {
  onChanged: () => void;
}) {
  const theme = useTheme();
  const s = createStudioStyles(theme);
  const p = s.palette;

  const [providers, setProviders] = useState<AdminProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [probeNotice, setProbeNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = () =>
    getAdminProviders()
      .then(rows => {
        setProviders(rows);
        setLoading(false);
      })
      .catch(async reason => {
        setError(await errorMessage(reason, 'Could not load providers.'));
        setLoading(false);
      });

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCreate = () => {
    setForm(emptyForm);
    setEditingId('new');
    setError('');
    setProbeNotice(null);
  };
  const startEdit = (provider: AdminProvider) => {
    setForm(formFromProvider(provider));
    setEditingId(provider.id);
    setError('');
    setProbeNotice(null);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setForm(emptyForm);
    setProbeNotice(null);
  };

  const runTest = async () => {
    if (!form.baseUrl.trim()) {
      setError('Base URL is required before testing.');
      return;
    }
    setTesting(true);
    setError('');
    setProbeNotice(null);
    try {
      const payload = toPayload(form);
      const res = await testAdminProvider({
        ...payload,
        provider_id: editingId && editingId !== 'new' ? editingId : undefined,
      });
      setProbeNotice({
        ok: true,
        text: `Connected (${res.model}) in ${res.latency_ms}ms · "${res.reply}"`,
      });
    } catch (reason) {
      setProbeNotice({
        ok: false,
        text: await errorMessage(reason, 'Connection test failed.'),
      });
    } finally {
      setTesting(false);
    }
  };

  const loadModels = async () => {
    if (!form.baseUrl.trim()) {
      setError('Base URL is required before loading models.');
      return;
    }
    setDiscovering(true);
    setError('');
    setProbeNotice(null);
    try {
      const payload = toPayload(form);
      const res = await discoverAdminProviderModels({
        ...payload,
        provider_id: editingId && editingId !== 'new' ? editingId : undefined,
      });
      if (!res.models.length) {
        setProbeNotice({
          ok: false,
          text: 'No models returned by the endpoint. Enter model names manually.',
        });
      } else {
        setForm(current => ({
          ...current,
          modelsText: res.models.join(', '),
          defaultModel: current.defaultModel.trim() || res.models[0],
        }));
        setProbeNotice({
          ok: true,
          text: `Loaded ${res.models.length} model${res.models.length === 1 ? '' : 's'}.`,
        });
      }
    } catch (reason) {
      setProbeNotice({
        ok: false,
        text: await errorMessage(
          reason,
          'Could not list models from this endpoint.',
        ),
      });
    } finally {
      setDiscovering(false);
    }
  };

  const submit = async () => {
    if (!form.label.trim() || !form.baseUrl.trim()) {
      setError('Label and base URL are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = toPayload(form);
      if (editingId === 'new') {
        await createAdminProvider(payload);
      } else if (editingId) {
        await updateAdminProvider(editingId, payload);
      }
      await load();
      onChanged();
      cancelEdit();
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not save this provider.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (provider: AdminProvider) => {
    setBusyId(provider.id);
    try {
      await updateAdminProvider(provider.id, { enabled: !provider.enabled });
      await load();
      onChanged();
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not update this provider.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (provider: AdminProvider) => {
    setConfirmDeleteId(null);
    setBusyId(provider.id);
    try {
      await deleteAdminProvider(provider.id);
      await load();
      onChanged();
    } catch (reason) {
      setError(await errorMessage(reason, 'Could not remove this provider.'));
    } finally {
      setBusyId(null);
    }
  };

  const toggleChipCss = (active: boolean) => css`
    border: 1px solid ${active ? p.borderActive : p.borderControl};
    border-radius: 999px;
    background: ${active ? p.surfaceActive : p.surfaceSubtle};
    color: ${active ? p.primaryText : p.textSecondary};
    cursor: pointer;
    font-size: 12px;
    font-weight: ${active ? 600 : 400};
    padding: 4px 10px;
  `;

  return (
    <div
      css={css`
        margin-bottom: 14px;
      `}
    >
      <div
        css={css`
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;
        `}
      >
        <strong
          css={css`
            color: ${p.text};
            font-size: 12px;
            font-weight: 600;
          `}
        >
          Manage providers
        </strong>
        {editingId === null && (
          <button type="button" css={s.primaryButtonCss} onClick={startCreate}>
            + Add provider
          </button>
        )}
      </div>

      {error && (
        <div
          css={css`
            margin-bottom: 8px;
            padding: 8px 10px;
            border: 1px solid ${p.errorBorder};
            border-radius: ${theme.borderRadius ?? 6}px;
            background: ${p.errorBg};
            color: ${p.error};
            font-size: 12px;
          `}
        >
          {error}
        </div>
      )}

      {!loading && providers.length === 0 && editingId === null && (
        <div
          css={css`
            ${s.panelCss};
            padding: 14px;
            color: ${p.textSecondary};
            font-size: 12px;
            text-align: center;
          `}
        >
          No providers yet. Add one to enable AI Studio chat for everyone.
        </div>
      )}

      {providers.length > 0 && (
        <div
          css={css`
            ${s.panelCss}; overflow: hidden;
          `}
        >
          {providers.map(item => (
            <div
              key={item.id}
              css={css`
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 10px 12px;
                border-top: 1px solid ${p.border};
                &:first-of-type {
                  border-top: none;
                }
              `}
            >
              <div
                css={css`
                  flex: 1;
                  min-width: 0;
                `}
              >
                <div
                  css={css`
                    color: ${p.text};
                    font-size: 12px;
                    font-weight: 600;
                  `}
                >
                  {item.label}
                </div>
                <small
                  css={css`
                    display: block;
                    margin-top: 2px;
                    overflow: hidden;
                    color: ${p.textSecondary};
                    font-size: 12px;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                  `}
                >
                  {(item.api_format ?? 'openai').toUpperCase()} ·{' '}
                  {item.base_url} · {item.models.length || 0} model
                  {item.models.length === 1 ? '' : 's'} ·{' '}
                  {item.has_api_key ? 'key set' : 'no key'}
                </small>
              </div>
              <Switch
                checked={item.enabled}
                disabled={busyId === item.id}
                onChange={() => toggleEnabled(item)}
                label={`${item.enabled ? 'Disable' : 'Enable'} ${item.label}`}
              />
              {confirmDeleteId === item.id ? (
                <>
                  <span
                    css={css`
                      color: ${p.error};
                      font-size: 12px;
                      white-space: nowrap;
                    `}
                  >
                    Remove?
                  </span>
                  <button
                    type="button"
                    css={s.dangerButtonCss}
                    onClick={() => remove(item)}
                    disabled={busyId === item.id}
                  >
                    Yes, remove
                  </button>
                  <button
                    type="button"
                    css={s.secondaryButtonCss}
                    onClick={() => setConfirmDeleteId(null)}
                    disabled={busyId === item.id}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    css={s.secondaryButtonCss}
                    onClick={() => startEdit(item)}
                    disabled={busyId === item.id}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    css={s.dangerButtonCss}
                    onClick={() => setConfirmDeleteId(item.id)}
                    disabled={busyId === item.id}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {editingId !== null && (
        <div
          css={css`
            ${s.panelCss}; margin-top: 10px;
            padding: 12px;
          `}
        >
          <strong
            css={css`
              display: block;
              margin-bottom: 10px;
              color: ${p.text};
              font-size: 12px;
              font-weight: 600;
            `}
          >
            {editingId === 'new' ? 'Add provider' : 'Edit provider'}
          </strong>

          <div
            css={css`
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 8px;
              margin-bottom: 8px;
            `}
          >
            <div>
              <label css={s.labelCss} htmlFor="ai-provider-label">
                Label
              </label>
              <input
                id="ai-provider-label"
                css={s.fieldCss}
                value={form.label}
                onChange={event =>
                  setForm({ ...form, label: event.target.value })
                }
                placeholder="OpenAI"
              />
            </div>
            <div>
              <label css={s.labelCss} htmlFor="ai-provider-api-format">
                Provider type
              </label>
              <select
                id="ai-provider-api-format"
                css={s.fieldCss}
                value={form.apiFormat}
                onChange={event => {
                  const next = event.target.value as ApiFormat;
                  const previous = API_FORMAT_OPTIONS.find(
                    option => option.value === form.apiFormat,
                  );
                  const chosen = API_FORMAT_OPTIONS.find(
                    option => option.value === next,
                  );
                  const keepUrl =
                    !chosen ||
                    !previous ||
                    form.baseUrl.trim() !== previous.baseUrl;
                  setForm({
                    ...form,
                    apiFormat: next,
                    baseUrl: keepUrl ? form.baseUrl : chosen.baseUrl,
                  });
                }}
              >
                {API_FORMAT_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            css={css`
              margin-bottom: 8px;
            `}
          >
            <div
              css={css`
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 4px;
              `}
            >
              <label
                css={css`
                  ${s.labelCss}; margin-bottom: 0;
                `}
                htmlFor="ai-provider-base-url"
              >
                Base URL
              </label>
              {form.apiFormat === 'openai' && (
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      label: form.label.trim() || 'Ollama (local)',
                      baseUrl: 'http://172.18.0.1:11434/v1',
                    })
                  }
                  css={css`
                    border: 0;
                    background: transparent;
                    color: ${p.primaryText};
                    cursor: pointer;
                    font-size: 12px;
                    padding: 0;
                  `}
                >
                  Use local Ollama
                </button>
              )}
            </div>
            <input
              id="ai-provider-base-url"
              css={s.fieldCss}
              value={form.baseUrl}
              onChange={event =>
                setForm({ ...form, baseUrl: event.target.value })
              }
              placeholder="https://api.openai.com/v1"
            />
            <div
              css={css`
                margin-top: 4px;
                color: ${p.textSecondary};
                font-size: 12px;
              `}
            >
              {
                API_FORMAT_OPTIONS.find(
                  option => option.value === form.apiFormat,
                )?.hint
              }
            </div>
          </div>

          <div
            css={css`
              margin-bottom: 8px;
            `}
          >
            <label css={s.labelCss} htmlFor="ai-provider-api-key">
              API key
            </label>
            <input
              id="ai-provider-api-key"
              type="password"
              autoComplete="new-password"
              css={s.fieldCss}
              value={form.apiKey}
              onChange={event =>
                setForm({ ...form, apiKey: event.target.value })
              }
              placeholder={
                editingId !== 'new'
                  ? 'Leave blank to keep the current key'
                  : 'sk-…'
              }
            />
          </div>

          <div
            css={css`
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 8px;
              margin-bottom: 8px;
            `}
          >
            <div>
              <label css={s.labelCss} htmlFor="ai-provider-default-model">
                Default model
              </label>
              <input
                id="ai-provider-default-model"
                css={s.fieldCss}
                value={form.defaultModel}
                onChange={event =>
                  setForm({ ...form, defaultModel: event.target.value })
                }
                placeholder={
                  API_FORMAT_OPTIONS.find(
                    option => option.value === form.apiFormat,
                  )?.modelPlaceholder ?? 'gpt-4.1-mini'
                }
              />
            </div>
            <div>
              <div
                css={css`
                  display: flex;
                  align-items: center;
                  justify-content: space-between;
                  margin-bottom: 4px;
                `}
              >
                <label
                  css={css`
                    ${s.labelCss}; margin-bottom: 0;
                  `}
                  htmlFor="ai-provider-models"
                >
                  Models (comma-separated)
                </label>
                {form.apiFormat !== 'azure' && (
                  <button
                    type="button"
                    disabled={discovering || saving}
                    onClick={loadModels}
                    css={css`
                      border: 0;
                      background: transparent;
                      color: ${p.primaryText};
                      cursor: pointer;
                      font-size: 12px;
                      padding: 0;
                      &:disabled {
                        opacity: 0.5;
                        cursor: not-allowed;
                      }
                    `}
                  >
                    {discovering ? 'Loading…' : 'Load models'}
                  </button>
                )}
              </div>
              <input
                id="ai-provider-models"
                css={s.fieldCss}
                value={form.modelsText}
                onChange={event =>
                  setForm({ ...form, modelsText: event.target.value })
                }
                placeholder="gpt-4.1-mini, gpt-4.1"
              />
            </div>
          </div>

          <div
            css={css`
              margin-bottom: 8px;
            `}
          >
            <span css={s.labelCss}>Capabilities</span>
            <div
              css={css`
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
              `}
            >
              {EXTRA_CAPABILITIES.map(item => {
                const active = form.capabilities.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    css={toggleChipCss(active)}
                    onClick={() =>
                      setForm({
                        ...form,
                        capabilities: active
                          ? form.capabilities.filter(c => c !== item.id)
                          : [...form.capabilities, item.id],
                      })
                    }
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            css={css`
              margin-bottom: 8px;
            `}
          >
            <span css={s.labelCss}>Reasoning effort tiers (optional)</span>
            <div
              css={css`
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
              `}
            >
              {EFFORT_TIERS.map(tier => {
                const active = form.effortLevels.includes(tier);
                return (
                  <button
                    key={tier}
                    type="button"
                    css={toggleChipCss(active)}
                    onClick={() =>
                      setForm({
                        ...form,
                        effortLevels: active
                          ? form.effortLevels.filter(t => t !== tier)
                          : [...form.effortLevels, tier],
                      })
                    }
                  >
                    {tier}
                  </button>
                );
              })}
            </div>
          </div>

          {form.effortLevels.length > 0 && (
            <div
              css={css`
                margin-bottom: 8px;
              `}
            >
              <label css={s.labelCss} htmlFor="ai-provider-effort-param">
                Effort request field
              </label>
              <input
                id="ai-provider-effort-param"
                css={s.fieldCss}
                value={form.effortParam}
                onChange={event =>
                  setForm({ ...form, effortParam: event.target.value })
                }
                placeholder="reasoning_effort"
              />
            </div>
          )}

          {probeNotice && (
            <output
              css={css`
                display: block;
                margin-top: 8px;
                padding: 8px 10px;
                border-radius: ${theme.borderRadius ?? 6}px;
                border: 1px solid
                  ${probeNotice.ok ? p.successBorder : p.errorBorder};
                background: ${probeNotice.ok ? p.successBg : p.errorBg};
                color: ${probeNotice.ok ? p.success : p.error};
                font-size: 12px;
              `}
            >
              {probeNotice.text}
            </output>
          )}

          <div
            css={css`
              display: flex;
              align-items: center;
              justify-content: space-between;
              margin-top: 10px;
              flex-wrap: wrap;
              gap: 8px;
            `}
          >
            <div
              css={css`
                display: flex;
                align-items: center;
                gap: 8px;
              `}
            >
              <Switch
                checked={form.enabled}
                onChange={() => setForm({ ...form, enabled: !form.enabled })}
                label="Enabled"
              />
              <span
                css={css`
                  color: ${p.textSecondary};
                  font-size: 12px;
                `}
              >
                Enabled
              </span>
            </div>
            <div
              css={css`
                display: flex;
                gap: 6px;
              `}
            >
              <button
                type="button"
                css={s.secondaryButtonCss}
                onClick={runTest}
                disabled={testing || saving}
              >
                {testing ? 'Testing…' : 'Test connection'}
              </button>
              <button
                type="button"
                css={s.secondaryButtonCss}
                onClick={cancelEdit}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                css={s.primaryButtonCss}
                onClick={submit}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save provider'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
