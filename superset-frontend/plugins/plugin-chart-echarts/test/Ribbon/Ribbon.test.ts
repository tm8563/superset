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
import buildQuery from '../../src/Ribbon/buildQuery';
import transformProps, {
  computeRibbonLayout,
} from '../../src/Ribbon/transformProps';
import type { EchartsRibbonChartProps } from '../../src/Ribbon/types';

test('Ribbon computeRibbonLayout puts Rank #1 on top of the stack and computes rank deltas', () => {
  const entities = [
    { entity: 'Alpha', entityKey: 'Alpha__["Alpha"]' },
    { entity: 'Beta', entityKey: 'Beta__["Beta"]' },
  ];
  const lookup = new Map<string, Map<string, number>>([
    [
      '2026-01',
      new Map([
        ['Alpha__["Alpha"]', 120],
        ['Beta__["Beta"]', 80],
      ]),
    ],
    [
      '2026-02',
      new Map([
        ['Alpha__["Alpha"]', 60],
        ['Beta__["Beta"]', 140],
      ]),
    ],
  ]);

  const { bandsByEntity } = computeRibbonLayout(
    ['2026-01', '2026-02'],
    entities,
    lookup,
    'desc',
    false,
  );

  const alphaJan = bandsByEntity.get('Alpha__["Alpha"]')![0];
  const betaJan = bandsByEntity.get('Beta__["Beta"]')![0];
  expect(alphaJan.rank).toBe(1);
  expect(alphaJan.yBottom).toBe(80);
  expect(alphaJan.yTop).toBe(200);
  expect(betaJan.rank).toBe(2);
  expect(betaJan.yBottom).toBe(0);
  expect(betaJan.yTop).toBe(80);

  const betaFeb = bandsByEntity.get('Beta__["Beta"]')![1];
  expect(betaFeb.rank).toBe(1);
  expect(betaFeb.rankDelta).toBe(1);
  expect(betaFeb.yTop).toBe(200);
});

test('Ribbon buildQuery & transformProps generate series ribbons and cross-filter labelMap', () => {
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.Ribbon,
    x_axis: 'quarter',
    groupby: ['dept'],
    metric: 'hours',
  });
  expect(
    query.queries[0].columns?.map(c => (typeof c === 'string' ? c : c.label)),
  ).toEqual(['quarter', 'dept']);
  expect(query.queries[0].metrics).toEqual(['hours']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.Ribbon,
      xAxis: 'quarter',
      groupby: ['dept'],
      metric: 'hours',
      normalizePercent: true,
    },
    width: 720,
    height: 440,
    queriesData: [
      {
        data: [
          { quarter: 'Q1', dept: 'Eng', hours: 300 },
          { quarter: 'Q1', dept: 'Sales', hours: 100 },
          { quarter: 'Q2', dept: 'Eng', hours: 150 },
          { quarter: 'Q2', dept: 'Sales', hours: 250 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsRibbonChartProps;

  const out = transformProps(props);
  expect((out.echartOptions.series as any[]).length).toBe(2);
  expect((out.echartOptions.yAxis as any).max).toBe(100);
  expect(Object.keys(out.labelMap)).toHaveLength(2);
});
