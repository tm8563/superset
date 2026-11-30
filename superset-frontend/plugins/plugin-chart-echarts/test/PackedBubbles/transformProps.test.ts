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
import transformProps from '../../src/PackedBubbles/transformProps';
import buildQuery from '../../src/PackedBubbles/buildQuery';
import { EchartsPackedBubblesChartProps } from '../../src/PackedBubbles/types';

const formData = {
  colorScheme: 'bnbColors',
  datasource: '3__table',
  viz_type: VizType.PackedBubbles,
  metric: 'sum__num',
  groupby: ['dept', 'project'],
};
const queriesData = [
  {
    data: [
      { dept: 'A', project: 'p1', sum__num: 100 },
      { dept: 'A', project: 'p2', sum__num: 25 },
      { dept: 'B', project: 'p3', sum__num: 50 },
      { dept: 'B', project: 'p4', sum__num: 0 },
      { dept: 'C', project: 'p5', sum__num: null },
    ],
  },
];
const makeProps = (overrides: object = {}, filterState: object = {}) =>
  new ChartProps({
    formData: { ...formData, ...overrides },
    width: 800,
    height: 600,
    queriesData,
    filterState,
    theme: supersetTheme,
  }) as unknown as EchartsPackedBubblesChartProps;

type Bubble = {
  name: string;
  value: [number, number, number, number];
  fill: string;
  opacity: number;
};
type Group = {
  children: { type: string; style: { text?: string; fill?: string } }[];
};
const seriesOf = (props: EchartsPackedBubblesChartProps) =>
  (
    transformProps(props).echartOptions as {
      series: {
        data: Bubble[];
        type: string;
        coordinateSystem: string;
        renderItem: (params: { dataIndex: number }) => Group;
      }[];
    }
  ).series[0];

test('one bubble per row with a positive value, largest first, inside the chart', () => {
  const series = seriesOf(makeProps());
  expect(series.type).toBe('custom');
  expect(series.coordinateSystem).toBe('none');
  expect(series.data.map(b => b.name)).toEqual(['A, p1', 'B, p3', 'A, p2']);
  series.data.forEach(({ value: [x, y, r] }) => {
    expect(x - r).toBeGreaterThanOrEqual(0);
    expect(x + r).toBeLessThanOrEqual(800);
    expect(y - r).toBeGreaterThanOrEqual(0);
    expect(y + r).toBeLessThanOrEqual(600);
  });
  // area follows the metric
  const [big, , small] = series.data;
  expect((small.value[2] / big.value[2]) ** 2).toBeCloseTo(0.25, 5);
});

test('bubbles of the same first dimension share a colour unless that is switched off', () => {
  const grouped = seriesOf(makeProps()).data;
  expect(grouped[0].fill).toBe(grouped[2].fill);
  expect(grouped[0].fill).not.toBe(grouped[1].fill);
  const single = seriesOf(makeProps({ colorByFirstDimension: false })).data;
  expect(single[0].fill).not.toBe(single[2].fill);
});

test('labels follow the label setting and are left out when switched off', () => {
  const texts = (overrides: object) => {
    const series = seriesOf(makeProps(overrides));
    return series.data.map(
      (_, dataIndex) =>
        series.renderItem({ dataIndex }).children.find(c => c.type === 'text')
          ?.style.text,
    );
  };
  expect(texts({})[0]).toBe('A, p1\n100');
  expect(texts({ labelType: 'key' })[0]).toBe('A, p1');
  expect(texts({ labelType: 'value' })[0]).toBe('100');
  expect(texts({ showLabels: false })).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
});

test('a cross-filter selection fades the other bubbles and maps names to dimension values', () => {
  const props = makeProps({}, { selectedValues: ['B, p3'] });
  const result = transformProps(props);
  const { data } = seriesOf(props);
  expect(data.find(b => b.name === 'B, p3')?.opacity).toBe(1);
  expect(data.find(b => b.name === 'A, p1')?.opacity).toBeLessThan(1);
  expect(result.selectedValues).toEqual({ 1: 'B, p3' });
  expect(result.labelMap['B, p3']).toEqual(['B', 'p3']);
  expect(result.groupby).toEqual(['dept', 'project']);
});

test('the tooltip gives the value and its share of what is shown', () => {
  const options = transformProps(makeProps()).echartOptions as {
    tooltip: { formatter: (p: object) => string };
  };
  const { data } = seriesOf(makeProps());
  const html = options.tooltip.formatter({ name: 'A, p1', data: data[0] });
  expect(html).toContain('A, p1');
  expect(html).toContain('100');
  expect(html).toContain('57.1%');
  expect(html).toContain('sum__num');
});

test('the tooltip names the metric by its verbose name when the dataset has one', () => {
  const props = new ChartProps({
    formData,
    width: 800,
    height: 600,
    queriesData,
    datasource: { verboseMap: { sum__num: 'Hours (H)' } },
    theme: supersetTheme,
  }) as unknown as EchartsPackedBubblesChartProps;
  const options = transformProps(props).echartOptions as {
    tooltip: { formatter: (p: object) => string };
  };
  const html = options.tooltip.formatter({
    name: 'A, p1',
    data: seriesOf(props).data[0],
  });
  expect(html).toContain('Hours (H)');
  expect(html).not.toContain('sum__num');
});

test('the query asks for the largest values first', () => {
  const { queries } = buildQuery({ ...formData, row_limit: 10 });
  expect(queries[0].orderby).toEqual([['sum__num', false]]);
  expect(queries[0].columns).toEqual(['dept', 'project']);
});

test('buildQuery falls back to metrics array when singular metric is unset', () => {
  const { queries } = buildQuery({
    datasource: '3__table',
    viz_type: VizType.PackedBubbles,
    groupby: ['dept'],
    metrics: ['hours_sum'],
    row_limit: 10,
  });
  expect(queries[0].orderby).toEqual([['hours_sum', false]]);
});

test('formats temporal groupby values with dateFormat and coltypeMapping', () => {
  const jan = Date.UTC(2026, 0, 1);
  const feb = Date.UTC(2026, 1, 1);
  const props = new ChartProps({
    formData: {
      ...formData,
      groupby: ['month', 'dept'],
      dateFormat: '%Y-%m',
      colorByFirstDimension: true,
    },
    width: 800,
    height: 600,
    queriesData: [
      {
        colnames: ['month', 'dept', 'sum__num'],
        coltypes: [
          GenericDataType.Temporal,
          GenericDataType.String,
          GenericDataType.Numeric,
        ],
        data: [
          { month: jan, dept: 'Eng', sum__num: 80 },
          { month: jan, dept: 'Ops', sum__num: 40 },
          { month: feb, dept: 'Eng', sum__num: 20 },
        ],
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsPackedBubblesChartProps;

  const series = seriesOf(props);
  expect(series.data.map(b => b.name)).toEqual([
    '2026-01, Eng',
    '2026-01, Ops',
    '2026-02, Eng',
  ]);
  expect(series.data[0].fill).toBe(series.data[1].fill);
});

test('handles zero/negative-only data, empty queriesData, and missing selected values safely', () => {
  const nonPositiveProps = new ChartProps({
    formData,
    width: 600,
    height: 400,
    queriesData: [
      {
        data: [
          { dept: 'A', project: 'p1', sum__num: 0 },
          { dept: 'B', project: 'p2', sum__num: -5 },
        ],
      },
    ],
    filterState: { selectedValues: ['DoesNotExist'] },
    theme: supersetTheme,
  }) as unknown as EchartsPackedBubblesChartProps;

  const nonPosOut = transformProps(nonPositiveProps);
  const opts = nonPosOut.echartOptions as {
    graphic?: { style?: { text?: string } }[];
    tooltip: { formatter: (p: unknown) => string };
  };
  expect(opts.graphic?.[0]?.style?.text).toContain('No positive values');
  expect(nonPosOut.selectedValues).toEqual({});
  expect(opts.tooltip.formatter({})).toBe('');

  const emptyProps = new ChartProps({
    formData: { ...formData, groupby: [] },
    width: 600,
    height: 400,
    queriesData: [],
    theme: supersetTheme,
  }) as unknown as EchartsPackedBubblesChartProps;
  expect(() => transformProps(emptyProps)).not.toThrow();
});
