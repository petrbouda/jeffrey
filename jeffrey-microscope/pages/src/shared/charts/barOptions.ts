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
import type { LineSeriesOption } from 'echarts/charts';
import { axisStyle, tooltipHtml, tooltipStyle } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';

const GRID = { left: 12, right: 24, top: 28, bottom: 12, outerBoundsMode: 'same' } as const;
const CATEGORY_NAME_GAP = 32;
const VALUE_NAME_GAP = 56;
const BAR_RADIUS = 4;
const VALUE_LABEL_FONT_SIZE = 11;
const MARKER_LABEL_HEIGHT = 16;
/** Markers closer than this many columns would write their labels over each other. */
const MARKER_LABEL_COLUMNS = 1.5;
/** A marker closer than this to the middle of a bar would run through the value written above it. */
const VALUE_CLEARANCE = 0.15;
const VALUE_SHIFT = 12;

type Format = (value: number) => string;

/** One bar of a chart. */
export interface Bar {
  label: string;
  value: number;
  color?: string;
}

interface BarChartDescription {
  /** What the values count, as the tooltip names it. */
  seriesName: string;
  format: Format;
}

/** A vertical line among the columns, such as a percentile of what they count. */
export interface ColumnMarker {
  /** In columns from the left: 2.5 is the middle of the third one. */
  at: number;
  label: string;
  /** Without one it is drawn muted and dashed. */
  color?: string;
}

export interface ColumnChart extends BarChartDescription {
  bars: Bar[];
  color: string;
  categoryTitle: string;
  valueTitle: string;
  /** Writes each bar's value above it. */
  showValues?: boolean;
  markers?: ColumnMarker[];
}

/** What ECharts hands a tooltip formatter for one point; only the fields read here. */
interface TooltipPoint {
  name: string;
  seriesName: string;
  color: string;
  value: number;
}

function pointRows(points: TooltipPoint[], format: Format): string {
  return tooltipHtml(
    points[0].name,
    points
      .filter(point => point.value !== 0 || points.length === 1)
      .map(point => ({
        color: point.color,
        name: point.seriesName,
        value: format(point.value)
      }))
  );
}

function barTooltip(format: Format): ChartOption['tooltip'] {
  return {
    ...tooltipStyle(),
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    formatter: (points: unknown) => pointRows(points as TooltipPoint[], format)
  };
}

function categoryAxis(categories: string[], title: string) {
  const style = axisStyle();
  return {
    ...style,
    type: 'category',
    data: categories,
    name: title,
    nameLocation: 'middle',
    nameGap: CATEGORY_NAME_GAP,
    splitLine: { show: false }
  } as const;
}

function valueAxis(title: string, format: Format) {
  const style = axisStyle();
  return {
    ...style,
    type: 'value',
    minInterval: 1,
    name: title,
    nameLocation: 'middle',
    nameGap: VALUE_NAME_GAP,
    axisLabel: { ...style.axisLabel, formatter: format }
  } as const;
}

/** The row above the chart each marker writes its label in, so that close ones stay readable. */
function labelRows(markers: ColumnMarker[]): number[] {
  const lastInRow: number[] = [];
  return markers.map(({ at }) => {
    const free = lastInRow.findIndex(last => at - last >= MARKER_LABEL_COLUMNS);
    const row = free === -1 ? lastInRow.length : free;
    lastInRow[row] = at;
    return row;
  });
}

/** Moves the value above a bar off a marker that would run through it. */
function valueOffset(column: number, markers: ColumnMarker[]): [number, number] {
  const middle = column + 0.5;
  const crossing = markers.find(({ at }) => Math.abs(at - middle) < VALUE_CLEARANCE);
  if (!crossing) {
    return [0, 0];
  }
  return [crossing.at < middle ? VALUE_SHIFT : -VALUE_SHIFT, 0];
}

/** A series without data that only carries the lines; its own axis counts columns continuously. */
function markerSeries(markers: ColumnMarker[], rows: number[]): LineSeriesOption {
  const muted = ChartColors.chartColor('color-text-muted');
  return {
    type: 'line',
    xAxisIndex: 1,
    data: [],
    silent: true,
    markLine: {
      silent: true,
      symbol: 'none',
      animation: false,
      data: markers.map(({ at, label, color }, index) => ({
        name: label,
        xAxis: at,
        lineStyle: { color: color ?? muted, type: color ? 'solid' : 'dashed', width: 1 },
        label: {
          formatter: '{b}',
          position: 'end',
          distance: 4 + rows[index] * MARKER_LABEL_HEIGHT,
          color: color ?? ChartColors.chartColor('color-text'),
          fontSize: VALUE_LABEL_FONT_SIZE
        }
      }))
    }
  };
}

/** Vertical bars, one per category: a distribution over ranges. */
export function columnOption(chart: ColumnChart): ChartOption {
  const markers = [...(chart.markers ?? [])].sort((a, b) => a.at - b.at);
  const rows = labelRows(markers);
  const markerSpace = Math.max(0, ...rows) * MARKER_LABEL_HEIGHT;
  return {
    animation: false,
    grid: { ...GRID, top: GRID.top + markerSpace },
    tooltip: barTooltip(chart.format),
    xAxis: [
      categoryAxis(
        chart.bars.map(bar => bar.label),
        chart.categoryTitle
      ),
      { type: 'value', show: false, min: 0, max: chart.bars.length }
    ],
    yAxis: {
      ...valueAxis(chart.valueTitle, value => Math.round(value).toString()),
      // Keeps the value of the highest bar clear of the markers' labels.
      boundaryGap: [0, markers.length > 0 ? '10%' : 0]
    },
    series: [
      {
        type: 'bar',
        name: chart.seriesName,
        data: chart.bars.map(({ value, color }, column) => ({
          value,
          itemStyle: { color },
          label: { offset: valueOffset(column, markers) }
        })),
        barWidth: '70%',
        itemStyle: { color: chart.color, borderRadius: [BAR_RADIUS, BAR_RADIUS, 0, 0] },
        label: {
          show: chart.showValues ?? false,
          position: 'top',
          color: ChartColors.chartColor('color-text'),
          fontSize: VALUE_LABEL_FONT_SIZE
        }
      },
      ...(markers.length > 0 ? [markerSeries(markers, rows)] : [])
    ]
  };
}

/** Horizontal bars in the given order from the top, each in its own color with its value beside it. */
export function rankedBarOption(chart: BarChartDescription & { bars: Bar[] }): ChartOption {
  const style = axisStyle();
  return {
    animation: false,
    grid: { ...GRID, right: 56 },
    tooltip: barTooltip(chart.format),
    xAxis: { ...style, type: 'value', minInterval: 1, axisLine: { show: false } },
    yAxis: {
      ...style,
      type: 'category',
      inverse: true,
      data: chart.bars.map(bar => bar.label),
      splitLine: { show: false }
    },
    series: [
      {
        type: 'bar',
        name: chart.seriesName,
        data: chart.bars.map(bar => ({ value: bar.value, itemStyle: { color: bar.color } })),
        barCategoryGap: '8%',
        label: {
          show: true,
          position: 'right',
          color: ChartColors.chartColor('color-text'),
          fontSize: VALUE_LABEL_FONT_SIZE,
          formatter: ({ value }) => chart.format(Number(value))
        }
      }
    ]
  };
}
