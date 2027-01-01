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
import { axisStyle, tooltipHtml, tooltipStyle, type TooltipRow } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';

const GRID = { left: 12, right: 24, top: 12, bottom: 56, outerBoundsMode: 'same' } as const;
const AXIS_NAME_GAP = 32;
const SCALE_LENGTH = 220;
const SCALE_THICKNESS = 12;
/** How strong the lowest value is drawn, so that it still stands out from a cell without one. */
const WEAKEST_SHADE = 0.12;
/** With more columns than this, a gap around a cell would take most of the cell. */
const MAX_COLUMNS_WITH_GAPS = 150;

/** One cell, at a column and a row of the axes. A cell left out is drawn empty. */
export interface HeatmapCell {
  column: number;
  row: number;
  value: number;
}

export interface HeatmapChart {
  columns: string[];
  /** From the bottom up. */
  rows: string[];
  cells: HeatmapCell[];
  color: string;
  columnTitle: string;
  rowTitle: string;
  format: (value: number) => string;
  tooltip: (cell: HeatmapCell) => { title: string; rows: Omit<TooltipRow, 'color'>[] };
}

/**
 * Cells of one hue, stronger for a higher value, over a scale whose handles hide the cells outside a
 * range. Draw it on a canvas: every cell would be an element of an SVG.
 */
export function heatmapOption(chart: HeatmapChart): ChartOption {
  const style = axisStyle();
  const axis = { ...style, type: 'category', splitLine: { show: false } } as const;
  const title = { nameLocation: 'middle', nameGap: AXIS_NAME_GAP } as const;
  return {
    animation: false,
    grid: GRID,
    xAxis: { ...axis, ...title, data: chart.columns, name: chart.columnTitle },
    yAxis: { ...axis, ...title, data: chart.rows, name: chart.rowTitle },
    visualMap: {
      type: 'continuous',
      min: 0,
      max: chart.cells.reduce((highest, cell) => Math.max(highest, cell.value), 1),
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemWidth: SCALE_THICKNESS,
      itemHeight: SCALE_LENGTH,
      textStyle: style.axisLabel,
      formatter: value => chart.format(Number(value)),
      inRange: { color: [ChartColors.withAlpha(chart.color, WEAKEST_SHADE), chart.color] },
      outOfRange: { color: 'transparent' }
    },
    tooltip: {
      ...tooltipStyle(),
      formatter: (params: unknown) => {
        const { dataIndex } = params as { dataIndex: number };
        const { title, rows } = chart.tooltip(chart.cells[dataIndex]);
        return tooltipHtml(
          title,
          rows.map(row => ({ ...row, color: chart.color }))
        );
      }
    },
    series: [
      {
        type: 'heatmap',
        data: chart.cells.map(({ column, row, value }) => [column, row, value]),
        itemStyle: {
          borderColor: ChartColors.chartColor('color-white'),
          borderWidth: chart.columns.length > MAX_COLUMNS_WITH_GAPS ? 0 : 1
        },
        emphasis: { itemStyle: { borderColor: ChartColors.chartColor('color-text') } }
      }
    ]
  };
}
