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
import { packCircles, readableTextColor } from '../../src/PackedBubbles/layout';

const VALUES = [980, 20, 640, 520, 5, 470, 410, 360, 300, 260, 61, 54, 47];

test('packCircles keeps every circle inside the area and apart from the others', () => {
  const circles = packCircles(VALUES, 800, 400);
  expect(circles).toHaveLength(VALUES.length);
  circles.forEach(c => {
    expect(c.x - c.r).toBeGreaterThanOrEqual(-0.001);
    expect(c.y - c.r).toBeGreaterThanOrEqual(-0.001);
    expect(c.x + c.r).toBeLessThanOrEqual(800.001);
    expect(c.y + c.r).toBeLessThanOrEqual(400.001);
  });
  circles.forEach((a, i) => {
    circles.slice(i + 1).forEach(b => {
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
    });
  });
});

test('packCircles makes the area proportional to the value and fills one side of the box', () => {
  const circles = packCircles(VALUES, 800, 400);
  const byIndex = new Map(circles.map(c => [c.index, c]));
  const largest = byIndex.get(0)!;
  const quarter = byIndex.get(VALUES.indexOf(260))!;
  expect((quarter.r / largest.r) ** 2).toBeCloseTo(260 / 980, 5);
  const spanX =
    Math.max(...circles.map(c => c.x + c.r)) -
    Math.min(...circles.map(c => c.x - c.r));
  const spanY =
    Math.max(...circles.map(c => c.y + c.r)) -
    Math.min(...circles.map(c => c.y - c.r));
  expect(Math.max(spanX / 800, spanY / 400)).toBeCloseTo(1, 5);
});

test('packCircles gives the same layout every time and puts the largest first', () => {
  const first = packCircles(VALUES, 600, 600);
  expect(packCircles(VALUES, 600, 600)).toEqual(first);
  expect(first[0].index).toBe(0);
});

test('packCircles leaves out values without a size and handles empty input', () => {
  const circles = packCircles([10, 0, -5, NaN, 4], 300, 300);
  expect(circles.map(c => c.index).sort()).toEqual([0, 4]);
  expect(packCircles([], 300, 300)).toEqual([]);
  expect(packCircles([1, 2], 0, 300)).toEqual([]);
  // a single bubble fills the smaller side
  const [only] = packCircles([7], 300, 200);
  expect(only).toMatchObject({ index: 0, x: 150, y: 100, r: 100 });
});

test('readableTextColor picks black on light fills and white on dark ones', () => {
  expect(readableTextColor('#FCC700')).toBe('#000000');
  expect(readableTextColor('#454E7C')).toBe('#ffffff');
  expect(readableTextColor('#fff')).toBe('#000000');
  expect(readableTextColor('rgb(20, 20, 20)')).toBe('#ffffff');
  expect(readableTextColor('not-a-colour')).toBe('#000000');
});
