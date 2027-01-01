/*
 * Jeffrey
 * Copyright (C) 2026 Petr Bouda
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { ChartOption } from '@shared/charts/echarts';
import ChartColors from '@shared/services/ChartColors';

/** How cell values become colors, as ECharts' visual map takes it. */
export type HeatmapColors = ChartOption['visualMap'];

/** The index of the value in a heatmap point: `[column, row, value, ...]`. */
const VALUE_DIMENSION = 2;

const NO_CHANGE = '#E6E6E6';
/** From the smallest change to the largest. */
const DECREASES = ['#90EE90', '#5cb85c', '#28a745', '#155724'];
const INCREASES = ['#FFA07A', '#FF6347', '#dc3545', '#721c24'];

/** One hue, from the surface at zero to the full color at the highest value. */
export function absoluteColors(maxValue: number): HeatmapColors {
  return {
    type: 'continuous',
    show: false,
    dimension: VALUE_DIMENSION,
    min: 0,
    max: Math.max(maxValue, 1),
    inRange: {
      color: [ChartColors.chartColor('color-white'), ChartColors.chartColor('color-subsecond-cell')]
    }
  };
}

/** Greens for decreases and reds for increases, in steps that grow with the largest change. */
export function differenceColors(minValue: number, maxValue: number): HeatmapColors {
  const thresholds = changeThresholds(Math.max(Math.abs(minValue), Math.abs(maxValue)));
  const steps = thresholds.map((from, index) => ({ from, to: thresholds[index + 1] }));
  return {
    type: 'piecewise',
    show: false,
    dimension: VALUE_DIMENSION,
    pieces: [
      ...steps.map(({ from, to }, i) => ({
        lte: -from,
        ...(to === undefined ? {} : { gt: -to }),
        color: DECREASES[i]
      })),
      { gt: -thresholds[0], lt: thresholds[0], color: NO_CHANGE },
      ...steps.map(({ from, to }, i) => ({
        gte: from,
        ...(to === undefined ? {} : { lt: to }),
        color: INCREASES[i]
      }))
    ]
  };
}

/**
 * Where a change starts to count as small, medium, large and very large: powers of the largest one,
 * which spreads the colors over a logarithmic scale and keeps small changes visible.
 */
export function changeThresholds(largest: number): number[] {
  if (largest <= 1) {
    return [0.1, 0.3, 0.5, 0.8];
  }
  return [
    Math.round(Math.max(1, Math.pow(largest, 0.25))),
    Math.round(Math.max(2, Math.pow(largest, 0.45))),
    Math.round(Math.max(5, Math.pow(largest, 0.65))),
    Math.round(Math.max(10, Math.pow(largest, 0.85)))
  ];
}
