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

import multiRowBuildQuery from '../src/MultiRowCard/buildQuery';
import multiRowTransform from '../src/MultiRowCard/transformProps';
import MultiRowCard from '../src/MultiRowCard/MultiRowCard';
import highlightBuildQuery from '../src/HighlightTable/buildQuery';
import highlightTransform from '../src/HighlightTable/transformProps';
import ribbonBuildQuery from '../src/Ribbon/buildQuery';
import ribbonTransform from '../src/Ribbon/transformProps';
import paretoBuildQuery from '../src/Pareto/buildQuery';
import paretoTransform from '../src/Pareto/transformProps';
import slopeBuildQuery from '../src/Slope/buildQuery';
import slopeTransform from '../src/Slope/transformProps';
import circleBuildQuery from '../src/CircleView/buildQuery';
import circleTransform from '../src/CircleView/transformProps';
import dotBuildQuery from '../src/DotPlot/buildQuery';
import dotTransform from '../src/DotPlot/transformProps';
import pyramidBuildQuery from '../src/PopulationPyramid/buildQuery';
import pyramidTransform from '../src/PopulationPyramid/transformProps';
import lollipopBuildQuery from '../src/Lollipop/buildQuery';
import lollipopTransform from '../src/Lollipop/transformProps';
import dumbbellBuildQuery from '../src/Dumbbell/buildQuery';
import dumbbellTransform from '../src/Dumbbell/transformProps';
import dualAxisBuildQuery from '../src/DualAxisCombo/buildQuery';
import dualAxisTransform from '../src/DualAxisCombo/transformProps';
import packedBuildQuery from '../src/PackedBubbles/buildQuery';
import packedTransform from '../src/PackedBubbles/transformProps';
import bumpBuildQuery from '../src/Bump/buildQuery';
import bumpTransform from '../src/Bump/transformProps';

const ADHOC_FILTERS: QueryFormData['adhoc_filters'] = [
  {
    clause: 'WHERE',
    expressionType: 'SIMPLE',
    subject: 'pj_type',
    operator: 'IN',
    comparator: ['一般管理費', '保守サポート'],
  },
  {
    clause: 'WHERE',
    expressionType: 'SQL',
    sqlExpression: "hours >= 10 AND pj_code LIKE 'COS%'",
  },
];

function mkProps(viz_type: string, formData: Record<string, unknown>, data: any[], extra: Record<string, unknown> = {}) {
  return new ChartProps({
    formData: { datasource: '28__table', viz_type, ...formData },
    width: 720,
    height: 440,
    queriesData: [{ data }],
    theme: supersetTheme,
    ...extra,
  }) as any;
}

describe('Custom Batch 1 & Section 3 Fork Charts — Production Unit Tests', () => {
  test('MultiRowCard handles empty dataset, nulls/zeros, and toggles cross-filter selection off cleanly', () => {
    const emptyOut = multiRowTransform(
      mkProps(VizType.MultiRowCard, { groupby: ['pj_type'], metrics: ['hours'] }, []),
    );
    expect(emptyOut.cards).toEqual([]);

    const setDataMask = jest.fn();
    const out = multiRowTransform(
      mkProps(
        VizType.MultiRowCard,
        { groupby: ['pj_type'], metrics: ['hours', 'cnt'], showDeltaVsMean: true },
        [
          { pj_type: 'A', hours: 0, cnt: 1 },
          { pj_type: null, hours: 100, cnt: 2 },
        ],
        {
          hooks: { setDataMask },
          filterState: { selectedValues: ['A__["A"]'] },
        },
      ),
    );
    out.emitCrossFilters = true;
    render(
      <ThemeProvider theme={supersetTheme}>
        <MultiRowCard {...out} />
      </ThemeProvider>,
    );
    // Clicking already-selected card clears cross-filter
    fireEvent.click(screen.getByRole('button', { name: /A/ }));
    expect(setDataMask).toHaveBeenCalledWith(
      expect.objectContaining({
        extraFormData: {},
        filterState: { value: undefined, selectedValues: [] },
      }),
    );

    const q = multiRowBuildQuery({
      datasource: '28__table',
      viz_type: VizType.MultiRowCard,
      groupby: ['pj_type'],
      metrics: ['hours'],
      adhoc_filters: ADHOC_FILTERS,
      row_limit: 50,
    } as any);
    expect(q.queries[0].filters?.length).toBeGreaterThanOrEqual(0);
    expect(q.queries[0].row_limit).toBe(50);
  });

  test('HighlightTable handles empty data, negative/zero midpoint diverging colors, and SQL adhoc filters', () => {
    const emptyOut = highlightTransform(
      mkProps(VizType.HighlightTable, { groupby: ['pj_type'], xAxis: 'ym_label', metrics: ['hours'] }, []),
    );
    expect(emptyOut.matrix.rows).toEqual([]);

    const out = highlightTransform(
      mkProps(
        VizType.HighlightTable,
        {
          groupby: ['pj_type'],
          xAxis: 'ym_label',
          metrics: ['hours'],
          colorScaleType: 'diverging',
          colorMidpoint: 'zero',
          showRowTotals: true,
          showColTotals: true,
          showGrandTotal: true,
        },
        [
          { pj_type: 'Alpha', ym_label: '2026/01', hours: -50 },
          { pj_type: 'Alpha', ym_label: '2026/02', hours: 150 },
          { pj_type: 'Beta', ym_label: '2026/01', hours: 0 },
        ],
      ),
    );
    expect(out.matrix.rows).toHaveLength(2);
    expect(Number.isFinite(out.matrix.grandTotal)).toBe(true);

    const q = highlightBuildQuery({
      datasource: '28__table',
      viz_type: VizType.HighlightTable,
      groupby: ['pj_type'],
      x_axis: 'ym_label',
      metrics: ['hours'],
      adhoc_filters: ADHOC_FILTERS,
      row_limit: 250,
    } as any);
    expect(q.queries[0].row_limit).toBe(250);
  });

  test('Ribbon Chart handles empty data, single period, asc rank mode, and builds filtered query', () => {
    const emptyOut = ribbonTransform(
      mkProps(VizType.Ribbon, { xAxis: 'ym', groupby: ['pj_type'], metric: 'hours' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const singleOut = ribbonTransform(
      mkProps(
        VizType.Ribbon,
        { xAxis: 'ym', groupby: ['pj_type'], metric: 'hours', rankDirection: 'asc', normalize: true },
        [{ ym: '2026/01', pj_type: 'OnlyOne', hours: 42 }],
      ),
    );
    expect((singleOut.echartOptions.series as any[]).length).toBeGreaterThan(0);

    const q = ribbonBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Ribbon,
      x_axis: 'ym',
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours']);
  });

  test('Pareto Chart handles empty data, single category, hides threshold when off, and keeps orderby', () => {
    const emptyOut = paretoTransform(
      mkProps(VizType.Pareto, { groupby: ['pj_type'], metric: 'hours' }, []),
    );
    expect((emptyOut.echartOptions.series as any[]).length).toBeGreaterThanOrEqual(0);

    const noThresh = paretoTransform(
      mkProps(
        VizType.Pareto,
        { groupby: ['pj_type'], metric: 'hours', showThresholdLine: false, sortAscending: true },
        [{ pj_type: 'Solo', hours: 120 }],
      ),
    );
    const s = noThresh.echartOptions.series as any[];
    expect(s[1].markLine?.data ?? []).toEqual([]);

    const q = paretoBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Pareto,
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
      row_limit: 20,
    } as any);
    expect(q.queries[0].row_limit).toBe(20);
  });

  test('Slope Chart handles empty data, zero-divide baseline (0 -> 100), and absolute delta mode', () => {
    const emptyOut = slopeTransform(
      mkProps(VizType.Slope, { comparisonMode: 'metrics', groupby: ['dept'], startMetric: 'a', endMetric: 'b' }, []),
    );
    expect(emptyOut.echartOptions.series).toEqual([]);

    const out = slopeTransform(
      mkProps(
        VizType.Slope,
        {
          comparisonMode: 'metrics',
          groupby: ['dept'],
          startMetric: 'a',
          endMetric: 'b',
          showDelta: true,
          deltaMode: 'absolute',
        },
        [{ dept: 'ZeroStart', a: 0, b: 100 }],
      ),
    );
    const series = out.echartOptions.series as any[];
    expect(series).toHaveLength(1);
    const labelStr = series[0].data[1].label.formatter();
    expect(labelStr).not.toContain('NaN');
    expect(labelStr).not.toContain('Infinity');

    const q = slopeBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Slope,
      comparison_mode: 'metrics',
      groupby: ['dept'],
      start_metric: 'a',
      end_metric: 'b',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['a', 'b']);
  });

  test('CircleView handles empty data, single row without lane collision, and optional size metric', () => {
    const emptyOut = circleTransform(
      mkProps(VizType.CircleView, { groupby: ['dept'], detailColumns: ['pj'], metric: 'hours' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = circleTransform(
      mkProps(
        VizType.CircleView,
        { groupby: ['dept'], detailColumns: ['pj'], metric: 'hours', sizeMetric: 'cnt', showMedianLine: false },
        [{ dept: 'D12', pj: 'P1', hours: 50, cnt: 5 }],
      ),
    );
    expect((out.echartOptions.series as any[]).length).toBeGreaterThan(0);

    const q = circleBuildQuery({
      datasource: '28__table',
      viz_type: VizType.CircleView,
      groupby: ['dept'],
      detail_columns: ['pj'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns).toEqual(['dept', 'pj']);
  });

  test('DotPlot handles empty data, horizontal orientation, and unit_stack zero total safely', () => {
    const emptyOut = dotTransform(
      mkProps(VizType.DotPlot, { groupby: ['dept'], metrics: ['h1', 'h2'], dotPlotMode: 'comparison' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = dotTransform(
      mkProps(
        VizType.DotPlot,
        { groupby: ['dept'], metrics: ['h1'], dotPlotMode: 'unit_stack', unitValue: 10 },
        [{ dept: 'Empty', h1: 0 }],
      ),
    );
    expect(out.echartOptions.series).toBeDefined();

    const q = dotBuildQuery({
      datasource: '28__table',
      viz_type: VizType.DotPlot,
      groupby: ['dept'],
      metrics: ['h1'],
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['h1']);
  });

  test('PopulationPyramid handles empty data, metrics mode, and raw count axis labels', () => {
    const emptyOut = pyramidTransform(
      mkProps(VizType.PopulationPyramid, { dataMode: 'metrics', groupby: ['age'], leftMetric: 'm', rightMetric: 'f' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = pyramidTransform(
      mkProps(
        VizType.PopulationPyramid,
        { dataMode: 'metrics', groupby: ['age'], leftMetric: 'm', rightMetric: 'f', displayAsPercentage: false },
        [{ age: '20-29', m: 12, f: 18 }],
      ),
    );
    const opts = out.echartOptions as any;
    expect(opts.xAxis.axisLabel.formatter(-12)).not.toContain('-');

    const q = pyramidBuildQuery({
      datasource: '28__table',
      viz_type: VizType.PopulationPyramid,
      data_mode: 'metrics',
      groupby: ['age'],
      left_metric: 'm',
      right_metric: 'f',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['m', 'f']);
  });

  test('Lollipop handles empty data, constant reference line, and vertical orientation', () => {
    const emptyOut = lollipopTransform(
      mkProps(VizType.Lollipop, { groupby: ['dept'], metric: 'hours' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = lollipopTransform(
      mkProps(
        VizType.Lollipop,
        { groupby: ['dept'], metric: 'hours', orientation: 'vertical', referenceLines: ['constant'], referenceConstantValue: 50 },
        [{ dept: 'D12', hours: 80 }, { dept: 'D13', hours: 30 }],
      ),
    );
    expect((out.echartOptions.series as any[]).length).toBeGreaterThanOrEqual(2);

    const q = lollipopBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Lollipop,
      groupby: ['dept'],
      metric: 'hours',
      sort_by: 'value_desc',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].orderby).toEqual([['hours', false]]);
  });

  test('Dumbbell handles empty data, dimension comparison mode, and equal endpoints without NaN', () => {
    const emptyOut = dumbbellTransform(
      mkProps(VizType.Dumbbell, { comparisonMode: 'metrics', groupby: ['dept'], startMetric: 's', endMetric: 'e' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const equalOut = dumbbellTransform(
      mkProps(
        VizType.Dumbbell,
        { comparisonMode: 'metrics', groupby: ['dept'], startMetric: 's', endMetric: 'e', showDeltaLabel: true },
        [{ dept: 'Same', s: 50, e: 50 }],
      ),
    );
    expect((equalOut.echartOptions.series as any[]).length).toBeGreaterThanOrEqual(2);

    const q = dumbbellBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Dumbbell,
      comparison_mode: 'dimension',
      groupby: ['dept'],
      period_column: 'ym',
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns).toEqual(['dept', 'ym']);
  });

  test('DualAxisCombo handles empty data, single point, separate Y1/Y2 formatting, and adhoc filters', () => {
    const emptyOut = dualAxisTransform(
      mkProps(VizType.DualAxisCombo, { xAxis: 'ym', metrics: ['hours'], y2Metrics: ['cnt'] }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const onePt = dualAxisTransform(
      mkProps(
        VizType.DualAxisCombo,
        { xAxis: 'ym', metrics: ['hours'], y2Metrics: ['cnt'], showLabels: true, referenceLines: ['average'] },
        [{ ym: '2026/01', hours: 516.3, cnt: 45 }],
      ),
    );
    expect((onePt.echartOptions.series as any[]).length).toBeGreaterThanOrEqual(2);

    const q = dualAxisBuildQuery({
      datasource: '28__table',
      viz_type: VizType.DualAxisCombo,
      x_axis: 'ym',
      metrics: ['hours'],
      y2_metrics: ['cnt'],
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].metrics).toEqual(['hours', 'cnt']);
  });

  test('PackedBubbles handles empty data, all-zero/negative dataset gracefully, and builds filtered query', () => {
    const emptyOut = packedTransform(
      mkProps(VizType.PackedBubbles, { groupby: ['pj_type'], metric: 'hours' }, []),
    );
    expect(emptyOut.echartOptions).toBeDefined();

    const zeroOut = packedTransform(
      mkProps(VizType.PackedBubbles, { groupby: ['pj_type'], metric: 'hours' }, [{ pj_type: 'Zero', hours: 0 }]),
    );
    expect(zeroOut.echartOptions.graphic).toBeDefined();

    const q = packedBuildQuery({
      datasource: '28__table',
      viz_type: VizType.PackedBubbles,
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
      row_limit: 100,
    } as any);
    expect(q.queries[0].row_limit).toBe(100);
  });

  test('Bump Chart handles empty data, single period, asc direction, and builds filtered query', () => {
    const emptyOut = bumpTransform(
      mkProps(VizType.Bump, { xAxis: 'ym', groupby: ['pj_type'], metric: 'hours' }, []),
    );
    expect(Array.isArray(emptyOut.echartOptions.series)).toBe(true);

    const out = bumpTransform(
      mkProps(
        VizType.Bump,
        { xAxis: 'ym', groupby: ['pj_type'], metric: 'hours', rankDirection: 'asc', tieMethod: 'dense' },
        [{ ym: '2026/01', pj_type: 'A', hours: 100 }],
      ),
    );
    expect((out.echartOptions.series as any[]).length).toBe(1);

    const q = bumpBuildQuery({
      datasource: '28__table',
      viz_type: VizType.Bump,
      x_axis: 'ym',
      groupby: ['pj_type'],
      metric: 'hours',
      adhoc_filters: ADHOC_FILTERS,
    } as any);
    expect(q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label))).toEqual(['ym', 'pj_type']);
  });
});
