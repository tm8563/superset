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
import { ChartProps, VizType } from '@superset-ui/core';
import { supersetTheme } from '@apache-superset/core/theme';
import buildQuery from '../../src/Bump/buildQuery';
import transformProps, {
  computeBumpRanks,
} from '../../src/Bump/transformProps';
import type { EchartsBumpChartProps } from '../../src/Bump/types';

test('Bump computeBumpRanks handles competition and dense ties cleanly', () => {
  const entities = [
    { entity: 'A', entityKey: 'A__["A"]' },
    { entity: 'B', entityKey: 'B__["B"]' },
    { entity: 'C', entityKey: 'C__["C"]' },
  ];
  const lookup = new Map([
    [
      'Q1',
      new Map([
        ['A__["A"]', 100],
        ['B__["B"]', 100],
        ['C__["C"]', 50],
      ]),
    ],
  ]);

  const comp = computeBumpRanks(
    ['Q1'],
    entities,
    lookup,
    'desc',
    'competition',
  );
  expect(comp.get('C__["C"]')?.get('Q1')?.rank).toBe(3);

  const dense = computeBumpRanks(['Q1'], entities, lookup, 'desc', 'dense');
  expect(dense.get('C__["C"]')?.get('Q1')?.rank).toBe(2);
});

test('Bump buildQuery puts x_axis before entity groupby', () => {
  const q = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Bump,
    x_axis: 'quarter',
    groupby: ['team'],
    metric: 'score',
  });
  expect(
    q.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['quarter', 'team']);
  expect(q.queries[0].metrics).toEqual(['score']);
  expect(q.queries[0].orderby?.[0]?.[1]).toBe(true);
});

test('Bump transformProps configures inverted Rank #1-on-top yAxis and delta tooltips', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Bump,
      xAxis: 'quarter',
      groupby: ['team'],
      metric: 'score',
    },
    width: 800,
    height: 500,
    queriesData: [
      {
        data: [
          { quarter: 'Q1', team: 'A', score: 50 },
          { quarter: 'Q1', team: 'B', score: 100 },
          { quarter: 'Q2', team: 'A', score: 120 },
          { quarter: 'Q2', team: 'B', score: 80 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsBumpChartProps;

  const out = transformProps(props);
  const opts = out.echartOptions as {
    yAxis: { inverse: boolean; min: number; max: number };
    series: any[];
    tooltip: { formatter: (params: any[]) => string };
  };
  expect(opts.yAxis.inverse).toBe(true);
  expect(opts.yAxis.min).toBe(1);
  expect(opts.yAxis.max).toBe(2);
  const q2Tip = opts.tooltip.formatter([{ dataIndex: 1 }]);
  expect(q2Tip).toContain('#1 A (▲ +1)');
  expect(q2Tip).toContain('#2 B (▼ -1)');
});

test('Bump transformProps pins single-entity rank #1 at the top instead of collapsing', () => {
  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Bump,
      xAxis: 'quarter',
      groupby: ['team'],
      metric: 'score',
    },
    width: 600,
    height: 400,
    queriesData: [{ data: [{ quarter: 'Q1', team: 'Solo', score: 42 }] }],
    theme: supersetTheme,
  }) as unknown as EchartsBumpChartProps;

  const opts = transformProps(props).echartOptions as {
    yAxis: {
      min: number;
      max: number;
      axisLabel: { formatter: (v: number) => string };
    };
  };
  expect(opts.yAxis.min).toBe(1);
  expect(opts.yAxis.max).toBe(2);
  expect(opts.yAxis.axisLabel.formatter(1)).toBe('#1');
  expect(opts.yAxis.axisLabel.formatter(2)).toBe('');
});
