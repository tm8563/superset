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
/**
 * HSC customization: circle packing for the Packed Bubbles chart. No library:
 * the plugin declares none that packs circles, and the dependency lock stays
 * as it is.
 *
 * Circles are placed largest first. Each one walks outward along a spiral from
 * the centre and stops at the first spot where it touches nothing already
 * placed, which gives the tight cluster the chart type is known for, with the
 * large values in the middle. The spiral is stretched to the shape of the
 * drawing area, and the finished cluster is scaled to fill it. The result
 * depends only on the input, so a chart looks the same every time it is drawn.
 */
export interface PackedCircle {
  /** Position in the input list. */
  index: number;
  x: number;
  y: number;
  r: number;
}

/** Relative gap between two circles, as a share of the largest radius. */
const PADDING = 0.04;
const TWO_PI = Math.PI * 2;

export function packCircles(
  values: number[],
  width: number,
  height: number,
): PackedCircle[] {
  const items = values
    .map((value, index) => ({ value, index }))
    .filter(item => Number.isFinite(item.value) && item.value > 0)
    .sort((a, b) => b.value - a.value || a.index - b.index);
  if (items.length === 0 || width <= 0 || height <= 0) {
    return [];
  }
  const max = items[0].value;
  // area, not radius, is proportional to the value
  const radii = items.map(item => Math.sqrt(item.value / max));
  const aspect = Math.min(3, Math.max(1 / 3, width / height));
  const stretchX = Math.sqrt(aspect);
  const stretchY = 1 / stretchX;
  const placed: { x: number; y: number; r: number }[] = [];

  radii.forEach(r => {
    if (placed.length === 0) {
      placed.push({ x: 0, y: 0, r });
      return;
    }
    // step along the spiral in arcs of about a third of this radius
    const step = Math.max(r, 0.05) / 3;
    let angle = 0;
    let distance = 0;
    let x = 0;
    let y = 0;
    for (let guard = 0; guard < 200000; guard += 1) {
      x = distance * Math.cos(angle) * stretchX;
      y = distance * Math.sin(angle) * stretchY;
      let free = true;
      for (let i = 0; i < placed.length; i += 1) {
        const other = placed[i];
        const gap = r + other.r + PADDING;
        const dx = x - other.x;
        const dy = y - other.y;
        if (dx * dx + dy * dy < gap * gap) {
          free = false;
          break;
        }
      }
      if (free) {
        break;
      }
      angle += step / Math.max(distance, step);
      distance = (step * angle) / TWO_PI;
    }
    placed.push({ x, y, r });
  });

  const minX = Math.min(...placed.map(c => c.x - c.r));
  const maxX = Math.max(...placed.map(c => c.x + c.r));
  const minY = Math.min(...placed.map(c => c.y - c.r));
  const maxY = Math.max(...placed.map(c => c.y + c.r));
  const scale = Math.min(width / (maxX - minX), height / (maxY - minY));
  const offsetX = (width - (maxX - minX) * scale) / 2 - minX * scale;
  const offsetY = (height - (maxY - minY) * scale) / 2 - minY * scale;
  return placed.map((circle, position) => ({
    index: items[position].index,
    x: circle.x * scale + offsetX,
    y: circle.y * scale + offsetY,
    r: circle.r * scale,
  }));
}

/** Black or white, whichever reads better on the fill (hex or rgb()). */
export function readableTextColor(fill: string): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(fill.trim());
  let rgb: number[] | null = null;
  if (hex) {
    const h =
      hex[1].length === 3
        ? hex[1]
            .split('')
            .map(ch => ch + ch)
            .join('')
        : hex[1];
    rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  } else {
    const match = /rgba?\(([^)]+)\)/i.exec(fill);
    if (match) {
      rgb = match[1]
        .split(',')
        .slice(0, 3)
        .map(part => Number(part));
    }
  }
  if (!rgb || rgb.some(Number.isNaN)) {
    return '#000000';
  }
  const [r, g, b] = rgb.map(channel => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#000000' : '#ffffff';
}
