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
import { tooltipHtml, tooltipStyle } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';

/** The hole's and the ring's radius: room for the total in the middle. */
const RADIUS: [string, string] = ['56%', '94%'];
/** A slice narrower than this many degrees is drawn without its percentage. */
const MIN_LABEL_ANGLE = 12;
const LABEL_FONT_SIZE = 10;

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** What ECharts hands the tooltip formatter for a slice; only the fields read here. */
interface SlicePoint {
  name: string;
  color: string;
  value: number;
  percent?: number;
}

/** A ring of slices with their share written on them; the text in the hole is the component's. */
export function donutOption(slices: DonutSlice[], format: (value: number) => string): ChartOption {
  const surface = ChartColors.chartColor('color-white');
  return {
    animation: false,
    tooltip: {
      ...tooltipStyle(),
      trigger: 'item',
      formatter: (point: unknown) => {
        const { name, color, value, percent } = point as SlicePoint;
        return tooltipHtml(name, [
          { color, name: `${(percent ?? 0).toFixed(1)}%`, value: format(value) }
        ]);
      }
    },
    series: [
      {
        type: 'pie',
        radius: RADIUS,
        minShowLabelAngle: MIN_LABEL_ANGLE,
        itemStyle: { borderColor: surface, borderWidth: 2 },
        label: {
          position: 'inside',
          color: surface,
          fontSize: LABEL_FONT_SIZE,
          fontWeight: 'bold',
          formatter: ({ percent }) => `${(percent ?? 0).toFixed(1)}%`
        },
        emphasis: { scale: false },
        data: slices.map(slice => ({
          name: slice.label,
          value: slice.value,
          itemStyle: { color: slice.color }
        }))
      }
    ]
  };
}
