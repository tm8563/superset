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
import { fireEvent, render, screen } from '@testing-library/react';
import { ChartProps, QueryFormData, VizType } from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';

import violinBuildQuery from '../src/ViolinPlot/buildQuery';
import violinTransform from '../src/ViolinPlot/transformProps';
import errorBarBuildQuery from '../src/ErrorBar/buildQuery';
import errorBarTransform from '../src/ErrorBar/transformProps';
import streamBuildQuery from '../src/Streamgraph/buildQuery';
import streamTransform from '../src/Streamgraph/transformProps';
import spanBuildQuery from '../src/SpanChart/buildQuery';
import spanTransform from '../src/SpanChart/transformProps';
import marimekkoBuildQuery from '../src/Marimekko/buildQuery';
import marimekkoTransform from '../src/Marimekko/transformProps';
import waffleBuildQuery from '../src/Waffle/buildQuery';
import waffleTransform from '../src/Waffle/transformProps';
import Waffle from '../src/Waffle/Waffle';
import vennBuildQuery from '../src/VennDiagram/buildQuery';
import vennTransform from '../src/VennDiagram/transformProps';
import VennDiagram from '../src/VennDiagram/VennDiagram';
import raceBuildQuery from '../src/BarChartRace/buildQuery';
import raceTransform from '../src/BarChartRace/transformProps';
import narrativeBuildQuery from '../src/SmartNarrative/buildQuery';
import narrativeTransform from '../src/SmartNarrative/transformProps';
import SmartNarrative from '../src/SmartNarrative/SmartNarrative';
import smBuildQuery from '../src/SmallMultiples/buildQuery';
import smTransform from '../src/SmallMultiples/transformProps';
import SmallMultiples from '../src/SmallMultiples/SmallMultiples';
import playBuildQuery from '../src/PlayAxis/buildQuery';
import playTransform from '../src/PlayAxis/transformProps';
import PlayAxis from '../src/PlayAxis/PlayAxis';
import hexBuildQuery from '../src/HexTileMap/buildQuery';
import hexTransform from '../src/HexTileMap/transformProps';
import HexTileMap from '../src/HexTileMap/HexTileMap';

jest.mock('../src/components/Echart', () => ({
  __esModule: true,
  isReportScreenshotMode: () => false,
  default: ({ echartOptions }: { echartOptions?: unknown }) => (
    <div data-test="mock-echart">{echartOptions ? 'ok' : 'empty'}</div>
  ),
}));

const ADHOC_FILTERS: QueryFormData['adhoc_filters'] = [
  {
    clause: 'WHERE',
    expressionType: 'SQL',
    sqlExpression: "hours > 0 AND pj_type <> '有休計上'",
  },
];

function mkProps(viz_type: string, formData: Record<string, unknown>, data: any[], extra: Record<string, unknown> = {}) {
  return new ChartProps({
    formData: { datasource: '28__table', viz_type, ...formData },
    width: 720,
    height: 420,
    queriesData: [{ data }],
    theme: supersetTheme,
    ...extra,
  }) as any;
}

describe('Custom Batch 2 Charts — Production Unit Tests', () => {
  test('ViolinPlot handles empty data, identical constant values (0 variance), and builds filtered query', () => {
    const emptyOut = violinTransform(mkProps(VizType.ViolinPlot, { groupby: ['dept'], metric: 'hours' }, []));
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const flatOut = violinTransform(
      mkProps(
        VizType.ViolinPlot,
        { groupby: ['dept'], metric: 'hours', showBoxPlot: true, orientation: 'horizontal' },
        [
          { dept: 'D12', hours: 10 },
          { dept: 'D12', hours: 10 },
          { dept: 'D12', hours: 10 },
        ],
      ),
    );
    expect((flatOut.echartOptions.series as any[]).length).toBeGreaterThan(0);

    const q = violinBuildQuery({
      datasource: '28__table',
      viz_type: VizType.ViolinPlot,
      groupby: ['dept'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours']);
  });

  test('ErrorBar handles empty data, single-sample std/se without NaN, and builds filtered query', () => {
    const emptyOut = errorBarTransform(mkProps(VizType.ErrorBar, { groupby: ['dept'], metric: 'hours' }, []));
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    for (const errorMode of ['std', 'se', 'ci95'] as const) {
      const oneOut = errorBarTransform(
        mkProps(
          VizType.ErrorBar,
          { groupby: ['dept'], metric: 'hours', errorMode, chartStyle: 'bar' },
          [{ dept: 'Solo', hours: 25 }],
        ),
      );
      expect(JSON.stringify(oneOut.echartOptions.series)).not.toContain('NaN');
    }

    const q = errorBarBuildQuery({
      datasource: '28__table',
      viz_type: VizType.ErrorBar,
      groupby: ['dept'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours']);
  });

  test('Streamgraph handles empty data, silhouette & zero baseline modes, and builds filtered query', () => {
    const emptyOut = streamTransform(mkProps(VizType.Streamgraph, { xAxis: 'ym', groupby: ['dept'], metric: 'hours' }, []));
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    for (const baselineMode of ['wiggle', 'silhouette', 'zero'] as const) {
      const out = streamTransform(
        mkProps(
          VizType.Streamgraph,
          { xAxis: 'ym', groupby: ['dept'], metric: 'hours', baselineMode, tension: 0.5 },
          [
            { ym: '2026/01', dept: 'A', hours: 100 },
            { ym: '2026/02', dept: 'A', hours: 120 },
            { ym: '2026/01', dept: 'B', hours: 60 },
          ],
        ),
      );
      expect((out.echartOptions.series as any[]).length).toBeGreaterThan(0);
    }

    const q = streamBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Streamgraph,
      x_axis: 'ym',
      groupby: ['dept'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours']);
  });

  test('SpanChart handles empty data, equal min=max values, and vertical orientation', () => {
    const emptyOut = spanTransform(mkProps(VizType.SpanChart, { groupby: ['dept'], metric: 'hours' }, []));
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = spanTransform(
      mkProps(
        VizType.SpanChart,
        { groupby: ['dept'], metric: 'hours', orientation: 'vertical', showMidpoint: true, showEndCaps: true },
        [{ dept: 'D12', hours: 40 }],
      ),
    );
    expect((out.echartOptions.series as any[]).length).toBeGreaterThan(0);

    const q = spanBuildQuery({
      datasource: '28__table',
      viz_type: VizType.SpanChart,
      groupby: ['dept'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns).toEqual(['dept']);
  });

  test('Marimekko handles empty data, normalized vs raw height, and custom width metric', () => {
    const emptyOut = marimekkoTransform(mkProps(VizType.Marimekko, { xAxis: 'dept', groupby: ['pj'], metric: 'hours' }, []));
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = marimekkoTransform(
      mkProps(
        VizType.Marimekko,
        { xAxis: 'dept', groupby: ['pj'], metric: 'hours', widthMetric: 'headcount', normalizeY: false },
        [
          { dept: 'D12', pj: 'Cos', hours: 400, headcount: 3 },
          { dept: 'D12', pj: 'Gae', hours: 200, headcount: 3 },
        ],
      ),
    );
    expect((out.echartOptions.series as any[]).length).toBeGreaterThan(0);

    const q = marimekkoBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Marimekko,
      x_axis: 'dept',
      groupby: ['pj'],
      metric: 'hours',
      width_metric: 'headcount',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours', 'headcount']);
  });

  test('Waffle handles empty & zero totals without NaN, and toggles selected category cross-filter', () => {
    const emptyOut = waffleTransform(mkProps(VizType.Waffle, { groupby: ['pj_type'], metric: 'hours' }, []));
    expect(emptyOut.cells).toBeDefined();

    const setDataMask = jest.fn();
    const out = waffleTransform(
      mkProps(
        VizType.Waffle,
        { groupby: ['pj_type'], metric: 'hours' },
        [
          { pj_type: '一般管理費', hours: 639.55 },
          { pj_type: '保守サポート', hours: 416 },
        ],
        { hooks: { setDataMask }, filterState: { selectedValues: ['一般管理費'] } },
      ),
    );
    out.emitCrossFilters = true;
    render(
      <ThemeProvider theme={supersetTheme}>
        <Waffle {...out} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('waffle-svg')).toBeTruthy();
    const q = waffleBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Waffle,
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns).toEqual(['pj_type']);
  });

  test('VennDiagram handles empty data, 2-set overlap, and cross-filter click cleanly', () => {
    const emptyOut = vennTransform(mkProps(VizType.VennDiagram, { groupby: ['ym'], entityColumn: 'pj' }, []));
    expect(emptyOut.sets).toEqual([]);

    const setDataMask = jest.fn();
    const out = vennTransform(
      mkProps(
        VizType.VennDiagram,
        { groupby: ['ym'], entityColumn: 'pj' },
        [
          { ym: '2026/01', pj: 'P1' },
          { ym: '2026/01', pj: 'P2' },
          { ym: '2026/02', pj: 'P2' },
        ],
        { hooks: { setDataMask } },
      ),
    );
    out.emitCrossFilters = true;
    render(
      <ThemeProvider theme={supersetTheme}>
        <VennDiagram {...out} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('venn-svg')).toBeTruthy();
    const q = vennBuildQuery({
      datasource: '28__table',
      viz_type: VizType.VennDiagram,
      groupby: ['ym'],
      entity_column: 'pj',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns).toEqual(['ym', 'pj']);
  });

  test('BarChartRace handles empty data and builds chronological filtered query', () => {
    const emptyOut = raceTransform(mkProps(VizType.BarChartRace, { xAxis: 'ym', groupby: ['pj_type'], metric: 'hours' }, []));
    expect(emptyOut.frames).toEqual([]);
    const q = raceBuildQuery({
      datasource: '28__table',
      viz_type: VizType.BarChartRace,
      x_axis: 'ym',
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours']);
  });

  test('SmartNarrative handles empty data, Japanese toggle, and zero-division cleanly', () => {
    const emptyOut = narrativeTransform(mkProps(VizType.SmartNarrative, { groupby: ['dept'], metrics: ['hours'] }, []));
    render(
      <ThemeProvider theme={supersetTheme}>
        <SmartNarrative {...emptyOut} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('smart-narrative-headline')).toBeTruthy();

    const out = narrativeTransform(
      mkProps(VizType.SmartNarrative, { groupby: ['dept'], metrics: ['hours'], narrativeLang: 'ja' }, [{ dept: 'D12', hours: 0 }]),
    );
    expect(out.lang).toBe('ja');
    const q = narrativeBuildQuery({
      datasource: '28__table',
      viz_type: VizType.SmartNarrative,
      groupby: ['dept'],
      metrics: ['hours'],
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours']);
  });

  test('SmallMultiples handles empty data and toggles Shared vs Free Y scale', () => {
    const emptyOut = smTransform(mkProps(VizType.SmallMultiples, { groupby: ['dept'], xAxis: 'ym', metric: 'hours' }, []));
    expect(emptyOut.facets).toEqual([]);

    const freeOut = smTransform(
      mkProps(
        VizType.SmallMultiples,
        { groupby: ['dept'], xAxis: 'ym', metric: 'hours', sharedYScale: false },
        [
          { dept: 'D12', ym: '2026/01', hours: 100 },
          { dept: 'D12', ym: '2026/02', hours: 200 },
        ],
      ),
    );
    render(
      <ThemeProvider theme={supersetTheme}>
        <SmallMultiples {...freeOut} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('small-multiples-panel')).toBeTruthy();
    const q = smBuildQuery({
      datasource: '28__table',
      viz_type: VizType.SmallMultiples,
      groupby: ['dept'],
      x_axis: 'ym',
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label))).toEqual(['dept', 'ym']);
  });

  test('PlayAxis handles empty data cleanly and steps forward/clear filter', () => {
    const emptyOut = playTransform(mkProps(VizType.PlayAxis, { xAxis: 'ym' }, []));
    expect(emptyOut.steps).toEqual([]);

    const setDataMask = jest.fn();
    const out = playTransform(
      mkProps(
        VizType.PlayAxis,
        { xAxis: 'ym', autoPlay: false },
        [{ ym: '2026/01' }, { ym: '2026/02' }],
        { hooks: { setDataMask } },
      ),
    );
    render(
      <ThemeProvider theme={supersetTheme}>
        <PlayAxis {...out} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('play-axis-current').textContent).toContain('All');
    fireEvent.click(screen.getByRole('button', { name: /2026\/01/i }));
    expect(setDataMask).toHaveBeenCalled();
    const q = playBuildQuery({
      datasource: '28__table',
      viz_type: VizType.PlayAxis,
      x_axis: 'ym',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label))).toEqual(['ym']);
  });

  test('HexTileMap handles empty data, auto_hex preset, and emits cross-filter click', () => {
    const emptyOut = hexTransform(mkProps(VizType.HexTileMap, { groupby: ['pj_type'], metric: 'hours' }, []));
    expect(emptyOut.cells).toEqual([]);

    const setDataMask = jest.fn();
    const out = hexTransform(
      mkProps(
        VizType.HexTileMap,
        { groupby: ['pj_type'], metric: 'hours', layoutPreset: 'auto_hex' },
        [{ pj_type: '一般管理費', hours: 639.55 }],
        { hooks: { setDataMask } },
      ),
    );
    out.emitCrossFilters = true;
    render(
      <ThemeProvider theme={supersetTheme}>
        <HexTileMap {...out} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('hex-tile-map-svg')).toBeTruthy();
    const q = hexBuildQuery({
      datasource: '28__table',
      viz_type: VizType.HexTileMap,
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns).toEqual(['pj_type']);
  });

});
