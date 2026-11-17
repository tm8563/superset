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
import { useState } from 'react';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from 'spec/helpers/testing-library';
import AIStudioContent from './AIStudioContent';
import {
  AIStudioProvider,
  openAIStudioDocked,
  registerAIStudioHost,
  resetAIStudioStateForTests,
  type AIStudioSection,
} from './AIStudioContext';
import AIStudioFloatingHost from './AIStudioFloatingHost';
import AIStudioScoped from './AIStudioScoped';
import * as api from './api';
import ProviderAdmin from './ProviderAdmin';
import { isAuthenticatedUser } from 'src/utils/getBootstrapData';

jest.mock('src/utils/getBootstrapData', () => ({
  __esModule: true,
  ...jest.requireActual('src/utils/getBootstrapData'),
  isAuthenticatedUser: jest.fn(() => true),
}));

jest.mock('./api', () => {
  const actual = jest.requireActual('./api');
  return {
    ...actual,
    getStudioBootstrap: jest.fn(),
    getDashboardContext: jest.fn(),
    getExploreContext: jest.fn(),
    getSqlLabContext: jest.fn(),
    getChanges: jest.fn(),
    getTasks: jest.fn(),
    submitChat: jest.fn(),
    pollGtfTaskUntilTerminal: jest.fn(),
    getTaskAnswer: jest.fn(),
    applyChange: jest.fn(),
    rejectChange: jest.fn(),
    restoreCheckpoint: jest.fn(),
    getAdminProviders: jest.fn(),
    createAdminProvider: jest.fn(),
    updateAdminProvider: jest.fn(),
    deleteAdminProvider: jest.fn(),
    testAdminProvider: jest.fn(),
    discoverAdminProviderModels: jest.fn(),
    uploadAttachment: jest.fn(),
    deleteAttachment: jest.fn(),
    cancelGtfTask: jest.fn(),
    errorMessage: jest.fn(),
  };
});

const mockedApi = api as jest.Mocked<typeof api>;

const BASE_BOOTSTRAP: api.StudioBootstrap = {
  safe_mode: true,
  is_admin: true,
  mcp_enabled: true,
  privacy: {
    guard_ready: true,
    remote_allowed: true,
    judge_configured: true,
  },
  providers: [
    {
      id: 'prov-1',
      label: 'Ollama (local)',
      models: ['qwen2.5:14b'],
      default_model: 'qwen2.5:14b',
      capabilities: ['chat', 'tools'],
      effort_levels: [],
      configured: true,
    },
  ],
  tools: [
    {
      name: 'get_dashboard_data',
      group: 'Dashboards',
      description: 'Read dashboard chart data and filter summaries.',
      can_use: true,
    },
    {
      name: 'query_dataset',
      group: 'Datasets',
      description: 'Query a dataset with RBAC and RLS.',
      can_use: false,
    },
  ],
};

function StudioHarness({
  initialSection = 'chat',
}: {
  initialSection?: AIStudioSection;
}) {
  const [section, setSection] = useState<AIStudioSection>(initialSection);
  return (
    <AIStudioContent
      section={section}
      onSectionChange={setSection}
      onClose={jest.fn()}
      onOpenPalette={jest.fn()}
      onNotify={jest.fn()}
      variant="dashboard"
    />
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.featureFlags = { AI_STUDIO_ENABLED: true };
  (isAuthenticatedUser as jest.Mock).mockReturnValue(true);
  resetAIStudioStateForTests({ mode: 'docked', open: false });
  mockedApi.getStudioBootstrap.mockResolvedValue(BASE_BOOTSTRAP);
  mockedApi.getChanges.mockResolvedValue([]);
  mockedApi.getTasks.mockResolvedValue([]);
  mockedApi.getAdminProviders.mockResolvedValue([]);
  mockedApi.errorMessage.mockImplementation(async (_err, fallback) => fallback);
});

test('restores privacy-masked answer from /tasks/<id>/answer, formats code safely, and handles count-only ToolCallTrail', async () => {
  mockedApi.submitChat.mockResolvedValue({
    task_id: 'task-1',
    gtf_task_uuid: 'gtf-1',
  });
  mockedApi.pollGtfTaskUntilTerminal.mockResolvedValue({
    uuid: 'gtf-1',
    status: 'success',
    payload: { content: '[[PERSON_1]] reviewed <img src=x onerror=alert(1)>' },
  });
  mockedApi.getTaskAnswer.mockResolvedValue({
    content:
      '**Alice** reviewed `ops_table` at /superset/dashboard/137/.\n\n```sql\nSELECT 1;\n```\n\n<img src=x onerror=alert(1)>',
  });
  mockedApi.getTasks
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      {
        id: 'task-1',
        title: 'Summary',
        status: 'completed',
        provider: 'Ollama (local)',
        model: 'qwen2.5:14b',
        tool_calls: [
          {
            tool: 'get_dashboard_data',
            arguments: 1,
            status: 'ok',
            latency_ms: 42,
          },
          { tool: 'stage_change', arguments: 4, status: 'ok', latency_ms: 12 },
        ],
      },
    ]);

  render(<StudioHarness />, { useRedux: true });

  const starter = await screen.findByRole('button', {
    name: /Summarize this dashboard and key numbers/i,
  });
  await userEvent.click(starter);

  expect(await screen.findByText('Alice')).toBeInTheDocument();
  expect(screen.getByText('ops_table')).toBeInTheDocument();
  expect(screen.queryByText(/\[\[PERSON_1\]\]/)).not.toBeInTheDocument();
  expect(screen.getByText('SELECT 1;')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Copy response' }),
  ).toBeInTheDocument();
  const dashLink = screen.getByRole('link', {
    name: '/superset/dashboard/137/',
  });
  expect(dashLink).toHaveAttribute('href', '/superset/dashboard/137/');
  // Literal HTML must render as text, never an img node
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(
    screen.getByText(/<img src=x onerror=alert\(1\)>/),
  ).toBeInTheDocument();

  // Numeric `arguments` trail and Review in Changes action both render without crash
  expect(screen.getByText('get_dashboard_data')).toBeInTheDocument();
  expect(screen.getByText('stage_change')).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: /Review in Changes/i }),
  ).toBeInTheDocument();
});

test('shows pending change badge, clean field diff, approve, and Undo / Restore checkpoint', async () => {
  const pendingChange: api.Change = {
    id: 'chg-1',
    title: 'Rename dashboard to Operations Overview',
    rationale: 'Clearer executive title',
    resource_type: 'dashboard',
    resource_id: '137',
    status: 'pending',
    before: { id: 137, dashboard_title: 'Ops Draft', css: 'body {}' },
    after: { dashboard_title: 'Operations Overview' },
  };
  const appliedChange: api.Change = {
    ...pendingChange,
    status: 'applied',
    checkpoint_id: 'cp-1',
    restored: false,
  };
  const restoredChange: api.Change = {
    ...appliedChange,
    restored: true,
  };

  mockedApi.getChanges
    .mockResolvedValueOnce([pendingChange])
    .mockResolvedValueOnce([appliedChange])
    .mockResolvedValueOnce([restoredChange]);
  mockedApi.applyChange.mockResolvedValue({ checkpoint_id: 'cp-1' });
  mockedApi.restoreCheckpoint.mockResolvedValue(undefined);

  render(<StudioHarness />, { useRedux: true });

  expect(await screen.findByTestId('pending-changes-badge')).toHaveTextContent(
    '1',
  );
  await userEvent.click(screen.getByRole('tab', { name: /Changes/i }));

  expect(
    await screen.findByText('Rename dashboard to Operations Overview'),
  ).toBeInTheDocument();
  expect(screen.getByText('Clearer executive title')).toBeInTheDocument();
  expect(screen.getByText(/- dashboard_title: Ops Draft/)).toBeInTheDocument();
  expect(
    screen.getByText(/\+ dashboard_title: Operations Overview/),
  ).toBeInTheDocument();
  // Unchanged snapshot keys like css should not clutter partial field diffs
  expect(screen.queryByText(/- css:/)).not.toBeInTheDocument();

  await userEvent.click(
    screen.getByRole('button', { name: 'Approve & apply' }),
  );
  await waitFor(() =>
    expect(mockedApi.applyChange).toHaveBeenCalledWith('chg-1'),
  );

  const restoreBtn = await screen.findByRole('button', {
    name: 'Undo / Restore',
  });
  await userEvent.click(restoreBtn);
  await waitFor(() =>
    expect(mockedApi.restoreCheckpoint).toHaveBeenCalledWith('cp-1'),
  );
  expect(await screen.findByText('RESTORED')).toBeInTheDocument();
});

test('Settings tab shows honest server privacy status and allow-listed MCP tool descriptions', async () => {
  render(<StudioHarness initialSection="settings" />, { useRedux: true });

  expect(
    await screen.findByText('Privacy & safety policy'),
  ).toBeInTheDocument();
  expect(screen.getByText('REQUIRED')).toBeInTheDocument();
  expect(screen.getByText('ACTIVE')).toBeInTheDocument();
  expect(screen.getByText('MASK + JUDGE')).toBeInTheDocument();

  expect(screen.getByText('get_dashboard_data')).toBeInTheDocument();
  expect(
    screen.getByText('Read dashboard chart data and filter summaries.'),
  ).toBeInTheDocument();
  expect(screen.getByText('ALLOW')).toBeInTheDocument();
  expect(screen.getByText('NO ACCESS')).toBeInTheDocument();
});

test('ProviderAdmin supports Azure/Anthropic/Gemini presets, Load models, and Test connection', async () => {
  const onChanged = jest.fn().mockResolvedValue(undefined);
  mockedApi.discoverAdminProviderModels.mockResolvedValue({
    models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
  });
  mockedApi.testAdminProvider.mockResolvedValue({
    ok: true,
    model: 'claude-sonnet-4-20250514',
    latency_ms: 123,
    reply: 'OK',
  });

  render(<ProviderAdmin onChanged={onChanged} />, { useRedux: true });

  await userEvent.click(
    await screen.findByRole('button', { name: '+ Add provider' }),
  );

  const formatSelect = await screen.findByLabelText('Provider type');
  await userEvent.selectOptions(formatSelect, 'anthropic');
  expect(screen.getByLabelText('Base URL')).toHaveValue(
    'https://api.anthropic.com/v1',
  );

  await userEvent.selectOptions(formatSelect, 'azure');
  expect(
    screen.queryByRole('button', { name: 'Load models' }),
  ).not.toBeInTheDocument();

  await userEvent.selectOptions(formatSelect, 'anthropic');
  await userEvent.type(screen.getByLabelText('API key'), 'sk-ant-test');

  await userEvent.click(screen.getByRole('button', { name: 'Load models' }));
  await waitFor(() =>
    expect(mockedApi.discoverAdminProviderModels).toHaveBeenCalledWith(
      expect.objectContaining({ api_format: 'anthropic' }),
    ),
  );
  expect(
    await screen.findByDisplayValue(
      'claude-sonnet-4-20250514, claude-3-5-haiku-20241022',
    ),
  ).toBeInTheDocument();

  await userEvent.click(
    screen.getByRole('button', { name: 'Test connection' }),
  );
  await waitFor(() =>
    expect(mockedApi.testAdminProvider).toHaveBeenCalledWith(
      expect.objectContaining({ api_format: 'anthropic' }),
    ),
  );
  expect(
    await screen.findByText(/Connected \(claude-sonnet-4-20250514\) in 123ms/),
  ).toBeInTheDocument();
});

test('supports accessible tab roles, file attachment upload + size chip, and usage telemetry footer', async () => {
  mockedApi.uploadAttachment.mockResolvedValue({
    id: 'att-1',
    kind: 'document',
    original_filename: 'manhours.csv',
    content_type: 'text/csv',
    size_bytes: 2048,
  });
  mockedApi.submitChat.mockResolvedValue({
    task_id: 'task-2',
    gtf_task_uuid: 'gtf-2',
  });
  mockedApi.pollGtfTaskUntilTerminal.mockResolvedValue({
    uuid: 'gtf-2',
    status: 'success',
    payload: { content: 'Parsed manhours summary.' },
  });
  mockedApi.getTaskAnswer.mockResolvedValue({
    content: 'Parsed manhours summary.',
    usage: { total_tokens: 412 },
  });

  render(<StudioHarness />, { useRedux: true });

  const chatTab = await screen.findByRole('tab', { name: /Chat/i });
  expect(chatTab).toHaveAttribute('aria-selected', 'true');

  const fileInput = document.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  const csvFile = new File(['dept,hours\nEng,40\n'], 'manhours.csv', {
    type: 'text/csv',
  });
  await userEvent.upload(fileInput, csvFile);

  expect(await screen.findByText('manhours.csv')).toBeInTheDocument();
  expect(screen.getByText('(2.0 KB)')).toBeInTheDocument();

  const textbox = screen.getByRole('textbox', { name: 'Message AI Studio' });
  await userEvent.type(textbox, 'Analyze uploaded CSV');
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));

  await waitFor(() =>
    expect(mockedApi.submitChat).toHaveBeenCalledWith(
      expect.objectContaining({ attachment_ids: ['att-1'] }),
    ),
  );
  expect(
    await screen.findByText('Parsed manhours summary.'),
  ).toBeInTheDocument();
  expect(screen.getByText(/412 tokens/)).toBeInTheDocument();
});

test('scrolls inside the message pane via scrollTop without calling window-hijacking scrollIntoView', async () => {
  const scrollIntoViewSpy = jest.fn();
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = scrollIntoViewSpy;
  mockedApi.submitChat.mockResolvedValue({
    task_id: 'task-3',
    gtf_task_uuid: 'gtf-3',
  });
  mockedApi.pollGtfTaskUntilTerminal.mockResolvedValue({
    uuid: 'gtf-3',
    status: 'success',
    payload: { content: 'Scoped scroll works.' },
  });
  mockedApi.getTaskAnswer.mockResolvedValue({
    content: 'Scoped scroll works.',
  });

  try {
    render(<StudioHarness />, { useRedux: true });
    const textbox = await screen.findByRole('textbox', {
      name: 'Message AI Studio',
    });
    await userEvent.type(textbox, 'Check scroll behavior');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Scoped scroll works.')).toBeInTheDocument();
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  } finally {
    Element.prototype.scrollIntoView = originalScrollIntoView;
  }
});

test('AIStudioScoped pins dashboard dock sticky to viewport height using offsets and omits duplicate rail', async () => {
  const { container, rerender } = render(
    <AIStudioScoped variant="dashboard" topOffset={88} bottomOffset={140} />,
    { useRedux: true },
  );
  // Closed by default: returns null so host view reclaims full width
  expect(container.querySelector('[data-test="ai-studio-dock"]')).toBeNull();

  rerender(
    <AIStudioScoped
      variant="dashboard"
      topOffset={88}
      bottomOffset={140}
      defaultOpen
    />,
  );
  const dock = container.querySelector('[data-test="ai-studio-dock"]');
  expect(dock).not.toBeNull();
  expect(dock).toHaveStyleRule('position', 'sticky');
  expect(dock).toHaveStyleRule('top', '88px');
  expect(dock).toHaveStyleRule('height', 'calc(100vh - 140px)');
  expect(dock).toHaveStyleRule('position', 'fixed', {
    media: '(max-width: 1199px)',
  });
  expect(
    container.querySelector('[aria-label="AI Studio navigation"]'),
  ).toBeNull();
  expect(await screen.findByRole('tablist')).toBeInTheDocument();
});

test('supports Docked <-> Floating hotline mode continuity, Minimize/Close to FAB, and Chart Explore context', async () => {
  mockedApi.getExploreContext.mockResolvedValue({
    view: 'explore',
    chart_id: 121,
    chart_name: '工数利用者一覧',
    datasource_id: 28,
    datasource_name: 'mh.v_project_hours',
    viz_type: 'pivot_table_v2',
  });

  registerAIStudioHost({
    variant: 'explore',
    exploreContext: {
      chartId: 121,
      datasourceId: 28,
      datasourceType: 'table',
      vizType: 'pivot_table_v2',
      chartName: '工数利用者一覧',
    },
  });
  openAIStudioDocked();

  const { container } = render(
    <AIStudioProvider>
      <AIStudioScoped variant="explore" />
      <AIStudioFloatingHost />
    </AIStudioProvider>,
    { useRedux: true },
  );

  expect(
    container.querySelector('[data-test="ai-studio-dock"]'),
  ).not.toBeNull();
  expect(
    await screen.findByRole('button', {
      name: /Explain this chart breakdown and key patterns/i,
    }),
  ).toBeInTheDocument();
  expect(await screen.findByText('mh.v_project_hours')).toBeInTheDocument();

  const input = screen.getByRole('textbox', { name: 'Message AI Studio' });
  await userEvent.type(input, 'Draft explore question');

  // Switch Docked -> Floating without losing draft prompt
  await userEvent.click(
    screen.getByRole('button', { name: 'Pop out to floating' }),
  );
  expect(container.querySelector('[data-test="ai-studio-dock"]')).toBeNull();
  expect(
    container.querySelector('[data-test="ai-studio-floating-popup"]'),
  ).not.toBeNull();
  expect(
    screen.getByRole('textbox', { name: 'Message AI Studio' }),
  ).toHaveValue('Draft explore question');

  // Minimize collapses popup to FAB launcher while keeping draft alive
  await userEvent.click(
    screen.getByRole('button', { name: 'Minimize AI Studio' }),
  );
  expect(
    container.querySelector('[data-test="ai-studio-floating-popup"]'),
  ).toBeNull();
  const fab = screen.getByRole('button', { name: 'Open AI Studio hotline' });
  expect(fab).toBeInTheDocument();

  await userEvent.click(fab);
  expect(
    screen.getByRole('textbox', { name: 'Message AI Studio' }),
  ).toHaveValue('Draft explore question');

  // Dock back to side
  await userEvent.click(screen.getByRole('button', { name: 'Dock to side' }));
  expect(
    container.querySelector('[data-test="ai-studio-dock"]'),
  ).not.toBeNull();
  expect(
    screen.getByRole('textbox', { name: 'Message AI Studio' }),
  ).toHaveValue('Draft explore question');
});
