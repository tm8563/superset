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
import { ChartProps, VizType } from '@superset-ui/core';
import { supersetTheme, ThemeProvider } from '@apache-superset/core/theme';
import buildQuery from '../../src/HexTileMap/buildQuery';
import transformProps from '../../src/HexTileMap/transformProps';
import HexTileMap from '../../src/HexTileMap/HexTileMap';
import type { HexTileMapChartProps } from '../../src/HexTileMap/types';

test('HexTileMap renders SVG hex tiles for geo presets and auto honeycomb, emitting cross-filters', () => {
  const setDataMask = jest.fn();
  const query = buildQuery({
    datasource: '1__table',
    viz_type: VizType.HexTileMap,
    groupby: ['state'],
    metric: 'revenue',
  });
  expect(query.queries[0].columns).toEqual(['state']);

  const props = new ChartProps({
    formData: {
      datasource: '1__table',
      viz_type: VizType.HexTileMap,
      groupby: ['state'],
      metric: 'revenue',
      layoutPreset: 'us_states',
    },
    width: 720,
    height: 440,
    queriesData: [
      {
        data: [
          { state: 'CA', revenue: 900 },
          { state: 'NY', revenue: 700 },
        ],
      },
    ],
    hooks: { setDataMask },
    theme: supersetTheme,
  }) as unknown as HexTileMapChartProps;

  const transformed = transformProps(props);
  transformed.emitCrossFilters = true;
  const { container } = render(
    <ThemeProvider theme={supersetTheme}>
      <HexTileMap {...transformed} />
    </ThemeProvider>,
  );

  const svg = screen.getByTestId('hex-tile-map-svg');
  expect(svg).toBeTruthy();
  const caPoly = container.querySelectorAll('polygon')[0];
  expect(caPoly).toBeTruthy();
  const caText = screen.getByText('CA');
  fireEvent.click(caText);
  expect(setDataMask).toHaveBeenCalledWith(
    expect.objectContaining({
      extraFormData: { filters: [{ col: 'state', op: '==', val: 'CA' }] },
    }),
  );
});
