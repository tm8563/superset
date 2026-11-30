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
import { GenericDataType } from '@apache-superset/core/common';
import { ChartProps, VizType } from '@superset-ui/core';
import { supersetTheme } from '@apache-superset/core/theme';
import buildQuery from '../../src/DualAxisCombo/buildQuery';
import transformProps from '../../src/DualAxisCombo/transformProps';
import type { EchartsDualAxisComboChartProps } from '../../src/DualAxisCombo/types';

test('DualAxisCombo buildQuery combines Y1 and Y2 metrics onto categorical X axis', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.DualAxisCombo,
    x_axis: 'dept',
    metrics: ['hours'],
    y2_metrics: ['cost_per_hr'],
    sort_by: 'y1_desc',
  });
  expect(
    q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['dept']);
  expect(q.queries[0].metrics).toEqual(['hours', 'cost_per_hr']);
  expect(q.queries[0].orderby).toEqual([['hours', false]]);
});

test('DualAxisCombo transformProps builds independent Y1 bar and Y2 line scales without temporal grain', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DualAxisCombo,
      xAxis: 'dept',
      metrics: ['hours'],
      y2Metrics: ['margin'],
      y1SeriesType: 'bar',
      y2SeriesType: 'smooth_line',
      y1Bounds: [0, 500],
      y2Bounds: [0, 1],
      zoomable: true,
    },
    width: 900,
    height: 550,
    queriesData: [
      {
        data: [
          { dept: 'Eng', hours: 320, margin: 0.42 },
          { dept: 'Ops', hours: 180, margin: 0.28 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDualAxisComboChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    grid: { left: number; right: number };
    xAxis: { type: string; data: string[] };
    yAxis: { min?: number; max?: number; show?: boolean; nameGap?: number }[];
    series: any[];
    dataZoom?: any[];
  };
  expect(opts.grid.left).toBeGreaterThanOrEqual(40);
  expect(opts.grid.right).toBeGreaterThanOrEqual(40);
  expect(opts.yAxis[0].nameGap).toBe(38);
  expect(opts.xAxis.type).toBe('category');
  expect(opts.xAxis.data).toEqual(['Eng', 'Ops']);
  expect(opts.yAxis[0].max).toBe(500);
  expect(opts.yAxis[1].show).toBe(true);
  expect(opts.yAxis[1].max).toBe(1);
  expect(opts.series[0].type).toBe('bar');
  expect(opts.series[0].yAxisIndex).toBe(0);
  expect(opts.series[1].type).toBe('line');
  expect(opts.series[1].yAxisIndex).toBe(1);
  expect(opts.dataZoom?.length).toBe(2);
  expect(out.groupby).toEqual(['dept']);
});

test('DualAxisCombo buildQuery supports y2_asc ordering', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.DualAxisCombo,
    x_axis: 'dept',
    metrics: ['hours'],
    y2_metrics: ['margin'],
    sort_by: 'y2_asc',
  });
  expect(q.queries[0].orderby).toEqual([['margin', true]]);
});

test('DualAxisCombo formats value labels on paired points and omits null points', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DualAxisCombo,
      xAxis: 'dept',
      groupby: ['shift'],
      metrics: ['hours'],
      y2Metrics: ['margin'],
      y1SeriesType: 'bar',
      y1Stack: true,
      y1ShowValue: true,
      y2ShowValue: true,
      y1Format: ',.0f',
      y2Format: '.1%',
      sortBy: 'y2_asc',
    },
    width: 900,
    height: 550,
    queriesData: [
      {
        data: [
          { dept: 'Eng', shift: 'Day', hours: 1200, margin: 0.45 },
          { dept: 'Eng', shift: 'Night', hours: null, margin: 0.35 },
          { dept: 'Ops', shift: 'Day', hours: 300, margin: 0.2 },
        ],
      },
    ],
    datasource: {
      verboseMap: { hours: 'Work Hours', margin: 'Efficiency Rate' },
    },
    theme: supersetTheme,
  }) as unknown as EchartsDualAxisComboChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    xAxis: { data: string[] };
    yAxis: { name: string }[];
    series: {
      name: string;
      stack?: string;
      label: {
        show: boolean;
        position: string;
        formatter: (p: { value: unknown }) => string;
      };
    }[];
  };

  expect(opts.xAxis.data).toEqual(['Ops', 'Eng']);
  expect(opts.yAxis[0].name).toBe('Work Hours');
  expect(opts.yAxis[1].name).toBe('Efficiency Rate');

  const y1Bar = opts.series.find(s => s.name === 'hours (Day)')!;
  expect(y1Bar.label.show).toBe(true);
  expect(y1Bar.label.position).toBe('inside');
  expect(y1Bar.label.formatter({ value: ['Eng', 1200] })).toBe('1,200');
  expect(y1Bar.label.formatter({ value: ['Eng', null] })).toBe('');

  const y2Line = opts.series.find(s => s.name === 'margin (Night)')!;
  expect(y2Line.label.show).toBe(true);
  expect(y2Line.label.position).toBe('top');
  expect(y2Line.label.formatter({ value: ['Eng', 0.35] })).toBe('35.0%');
});

test('DualAxisCombo formats temporal X axis chronologically and keeps cross-filter keys', () => {
  const mar = Date.UTC(2026, 2, 1);
  const apr = Date.UTC(2026, 3, 1);
  const feb = Date.UTC(2026, 1, 1);
  const marKey = `${new Date(mar).toISOString()}__[${mar}]`;
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DualAxisCombo,
      xAxis: 'month',
      metrics: ['hours'],
      y2Metrics: ['cost'],
      dateFormat: '%Y-%m',
      sortBy: 'alpha_asc',
    },
    filterState: { selectedValues: [marKey] },
    width: 800,
    height: 500,
    queriesData: [
      {
        colnames: ['month', 'hours', 'cost'],
        coltypes: [
          GenericDataType.Temporal,
          GenericDataType.Numeric,
          GenericDataType.Numeric,
        ],
        data: [
          { month: mar, hours: 300, cost: 30 },
          { month: apr, hours: 100, cost: 10 },
          { month: feb, hours: 200, cost: 20 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDualAxisComboChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    xAxis: { data: string[] };
    series: { data: { itemStyle: { opacity: number } }[] }[];
  };
  expect(opts.xAxis.data).toEqual(['2026-02', '2026-03', '2026-04']);
  expect(opts.series[0].data[0].itemStyle.opacity).toBeLessThan(1);
  expect(opts.series[0].data[1].itemStyle.opacity).toBe(1);
  expect(out.selectedValues).toEqual({ 0: marKey });
});

test('DualAxisCombo separates Y1/Y2 reference analytics, trend lines, log alignTicks guard, and tooltips', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DualAxisCombo,
      xAxis: 'dept',
      metrics: ['hours'],
      y2Metrics: ['rate'],
      y1Format: ',.0f',
      y2Format: '.1%',
      referenceLines: ['average'],
      referenceLineScope: 'series',
      showTrendLine: true,
      trendLineModel: 'linear',
      alignYAxesZero: true,
      y1LogAxis: true,
      sortBy: 'alpha_asc',
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { dept: 'A', hours: 100, rate: 0.2 },
          { dept: 'B', hours: 300, rate: 0.4 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsDualAxisComboChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    yAxis: { alignTicks: boolean; type: string }[];
    series: {
      name: string;
      yAxisIndex: number;
      markLine?: {
        label: { formatter: (p: { name?: string; value?: unknown }) => string };
        data: { yAxis: number }[];
      };
    }[];
    tooltip: { formatter: (p: unknown) => string };
  };

  expect(opts.yAxis[0].type).toBe('log');
  expect(opts.yAxis[0].alignTicks).toBe(false);
  expect(opts.yAxis[1].alignTicks).toBe(false);

  const y1Series = opts.series.find(s => s.name === 'hours')!;
  const y2Series = opts.series.find(s => s.name === 'rate')!;
  expect(y1Series.markLine?.data[0].yAxis).toBeCloseTo(200, 6);
  expect(
    y1Series.markLine?.label.formatter({ name: 'Average', value: 200 }),
  ).toBe('Average: 200');
  expect(y2Series.markLine?.data[0].yAxis).toBeCloseTo(0.3, 6);
  expect(
    y2Series.markLine?.label.formatter({ name: 'Average', value: 0.3 }),
  ).toBe('Average: 30.0%');

  const y2TrendIdx = opts.series.findIndex(
    s => s.name.startsWith('rate (') && s.yAxisIndex === 1,
  );
  expect(y2TrendIdx).toBeGreaterThan(-1);
  const tipHtml = opts.tooltip.formatter([
    {
      seriesIndex: y2TrendIdx,
      seriesName: opts.series[y2TrendIdx].name,
      axisValueLabel: 'A',
      value: ['A', 0.25],
    },
  ]);
  expect(tipHtml).toContain('25.0%');

  // Empty query data must not crash
  const emptyProps = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.DualAxisCombo,
      xAxis: 'dept',
      metrics: ['hours'],
      y2Metrics: ['rate'],
      referenceLineScope: 'all',
      showTrendLine: true,
    },
    width: 400,
    height: 300,
    queriesData: [],
    theme: supersetTheme,
  }) as unknown as EchartsDualAxisComboChartProps;
  expect(() => transformProps(emptyProps)).not.toThrow();
});
