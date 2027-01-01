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
import { byteScale } from '@shared/charts/byteAxis';
import { axisStyle, tooltipHtml, tooltipStyle, type TooltipRow } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';
import AxisFormatType from '@/services/timeseries/AxisFormatType';
import type { VisibleWindow } from '@/services/timeseries/InitialVisibleWindow';
import type TimeConverter from '@/services/timeseries/TimeConverter';
import TimeseriesDownsampler from '@/services/timeseries/TimeseriesDownsampler';
import { formatAxisValue } from '@/services/timeseries/ValueFormat';

/**
 * Builds the option of the time series chart: the main chart of the visible window above, and below
 * it a navigator of the whole recording with the window on it, which a slider moves and resizes.
 * Both are grids of one ECharts instance.
 */

// Point budgets per series. The navigator spans the whole recording in a thin strip, so it gets a
// smaller one than the main chart, which only draws the visible window. Both are downsampled
// peak-preserving, so a spike survives whatever the budget is.
const MAIN_MAX_POINTS = 5000;
const NAVIGATOR_MAX_POINTS = 1500;

const MAIN_TOP = 30;
const MAIN_HEIGHT = 286;
const NAVIGATOR_TOP = 326;
const NAVIGATOR_HEIGHT = 96;
const NAVIGATOR_EDGE = 10;
/** Room above the navigator's highest value for the bar that moves the window. */
const NAVIGATOR_HEADROOM = 1.2;
const HANDLE_SIZE = '42%';
/** Where the main chart ends and the navigator begins, in pixels from the top. */
export const MAIN_CHART_BOTTOM = NAVIGATOR_TOP;
export const TIMESERIES_HEIGHT = NAVIGATOR_TOP + NAVIGATOR_HEIGHT + 8;

const MAIN = 0;
const NAVIGATOR = 1;
const TICKS = 5;
const BASE_Z = 2;
const REFERENCE_Z = 20;
const SECOND_IN_MILLIS = 1000;
const POINT_SIZE = 12;

export type TimeseriesKind = 'area' | 'bar' | 'scatter';

/** One line of the chart. Points are `[time, value]` in the chart's data time unit. */
export interface TimeseriesLine {
  name: string;
  data: number[][];
  color: string;
  format?: AxisFormatType;
  /** Draws against the axis on the right. */
  onSecondaryAxis?: boolean;
  /** Lies over the others instead of being stacked with them, such as the search highlight. */
  overlay?: boolean;
}

/** One of the value axes; its title is only drawn when there are two. */
export interface ValueAxis {
  title: string;
  format?: AxisFormatType;
}

/** A vertical marker at a time of the recording, with a chip and an optional HTML tooltip. */
export interface TimeMarker {
  x: number;
  label: string;
  color: string;
}

/** A horizontal line at a value of the first axis, such as a percentile. */
export interface ReferenceLine {
  value: number;
  label: string;
}

export interface TimeseriesChart {
  lines: TimeseriesLine[];
  /** One axis, or two when the second series is measured in something else. */
  axes: [ValueAxis] | [ValueAxis, ValueAxis];
  bounds: { min: number; max: number };
  window: VisibleWindow;
  time: TimeConverter;
  kind: TimeseriesKind;
  stacked: boolean;
  markers: TimeMarker[];
  referenceLines?: ReferenceLine[];
  selectionColor: string;
  /** Whether the axis tooltip should stay away, as while a marker shows its own. */
  tooltipSuppressed?: () => boolean;
}

type LineOption = Extract<NonNullable<ChartOption['series']>, readonly unknown[]>[number];

/** What ECharts hands the axis tooltip for one series; only the fields read here. */
interface AxisPoint {
  seriesIndex: number;
  value: [number, number];
}

function inWindow(time: number, window: VisibleWindow): boolean {
  return time >= window.start && time <= window.end;
}

function chartPoints(data: number[][], maxPoints: number, time: TimeConverter): number[][] {
  return TimeseriesDownsampler.downsamplePeaks(data, maxPoints).map(point => [
    time.toChartTime(point[0]),
    point[1]
  ]);
}

/** The highest value the lines reach together when stacked, or on their own when not. */
export function highestValue(lines: TimeseriesLine[], stacked: boolean): number {
  const overlays = lines.filter(line => line.overlay || !stacked);
  const stack = lines.filter(line => !line.overlay && stacked);

  let max = 0;
  for (const line of overlays) {
    for (const point of line.data) {
      max = Math.max(max, point[1]);
    }
  }
  const longest = stack.reduce((length, line) => Math.max(length, line.data.length), 0);
  for (let i = 0; i < longest; i++) {
    max = Math.max(
      max,
      stack.reduce((sum, line) => sum + (line.data[i]?.[1] ?? 0), 0)
    );
  }
  return max;
}

/** How an axis ends and ticks: byte axes on round KB, MB or GB, all others as ECharts rounds. */
function axisScale(chart: TimeseriesChart, axisIndex: number, format?: AxisFormatType) {
  if (format === AxisFormatType.BYTES) {
    const lines = chart.lines.filter(line => Number(line.onSecondaryAxis ?? false) === axisIndex);
    const scale = byteScale(highestValue(lines, chart.stacked));
    if (scale) {
      return { min: 0, ...scale };
    }
  }
  const wholeNumbers =
    format === undefined || format === AxisFormatType.NUMBER || format === AxisFormatType.BYTES;
  return { min: 0, splitNumber: TICKS, minInterval: wholeNumbers ? 1 : undefined };
}

function mainValueAxes(chart: TimeseriesChart) {
  const style = axisStyle();
  const titled = chart.axes.length > 1;
  return chart.axes.map((axis, index) => ({
    ...style,
    ...axisScale(chart, index, axis.format),
    type: 'value' as const,
    gridIndex: MAIN,
    position: index === 0 ? ('left' as const) : ('right' as const),
    name: titled ? axis.title : undefined,
    nameLocation: 'middle' as const,
    nameRotate: index === 0 ? 90 : -90,
    splitLine: { ...style.splitLine, show: index === 0 },
    axisLabel: {
      ...style.axisLabel,
      formatter: (value: number) => formatAxisValue(value, axis.format)
    }
  }));
}

function navigatorValueAxes(chart: TimeseriesChart) {
  return chart.axes.map(() => ({
    type: 'value' as const,
    gridIndex: NAVIGATOR,
    min: 0,
    max: (extent: { max: number }) => extent.max * NAVIGATOR_HEADROOM || 1,
    show: false
  }));
}

function areaFill(color: string) {
  return {
    color: {
      type: 'linear' as const,
      x: 0,
      y: 0,
      x2: 0,
      y2: 1,
      colorStops: [
        { offset: 0, color },
        { offset: 1, color: ChartColors.withAlpha(color, 0.25) }
      ]
    },
    opacity: 0.3
  };
}

function area(line: TimeseriesLine, smooth: boolean) {
  return {
    type: 'line' as const,
    showSymbol: false,
    // Keeps the curve from swinging past a spike's neighbours, or below zero.
    smooth: smooth ? 0.3 : false,
    smoothMonotone: 'x' as const,
    lineStyle: { width: 1, color: line.color },
    areaStyle: areaFill(line.color)
  };
}

function marks(chart: TimeseriesChart, line: TimeseriesLine) {
  switch (chart.kind) {
    case 'bar':
      return { type: 'bar' as const, barMaxWidth: 24, itemStyle: { opacity: 0.85 } };
    case 'scatter':
      return {
        type: 'scatter' as const,
        symbolSize: POINT_SIZE,
        itemStyle: {
          opacity: 0.8,
          borderWidth: 2,
          borderColor: ChartColors.chartColor('color-white')
        }
      };
    case 'area':
      return area(line, true);
  }
}

function markerLines(chart: TimeseriesChart, grid: number) {
  const chip = grid === MAIN;
  const shown = chip
    ? chart.markers.filter(marker => inWindow(marker.x, chart.window))
    : chart.markers;
  return {
    silent: !chip,
    symbol: 'none',
    animation: false,
    data: shown.map(marker => ({
      name: marker.label,
      xAxis: chart.time.toChartTime(marker.x),
      lineStyle: { color: marker.color, type: 'solid' as const, width: chip ? 1.5 : 1 },
      label: {
        show: chip,
        position: 'end' as const,
        formatter: '{b}',
        backgroundColor: marker.color,
        color: ChartColors.chartColor('color-white'),
        fontSize: 11,
        fontWeight: 'bold' as const,
        padding: [3, 6],
        borderRadius: 2
      }
    }))
  };
}

function series(chart: TimeseriesChart, grid: number): LineOption[] {
  const navigator = grid === NAVIGATOR;
  return chart.lines.map((line, index) => {
    const visible = navigator
      ? line.data
      : line.data.filter(point => inWindow(point[0], chart.window));
    const axisIndex = grid * chart.axes.length + (line.onSecondaryAxis ? 1 : 0);
    return {
      ...(navigator ? area(line, false) : marks(chart, line)),
      name: line.name,
      color: line.color,
      xAxisIndex: grid,
      yAxisIndex: axisIndex,
      stack: chart.stacked && !line.overlay ? `stack-${axisIndex}` : undefined,
      silent: navigator,
      // A stacked line that adds nothing lies on the one below it, which then stays visible.
      z: chart.stacked && !line.overlay ? BASE_Z - index / chart.lines.length : BASE_Z + index,
      // A lone sample has no line to be seen by.
      ...(visible.length === 1 && { showSymbol: true }),
      data: chartPoints(visible, navigator ? NAVIGATOR_MAX_POINTS : MAIN_MAX_POINTS, chart.time),
      markLine: index === 0 ? markerLines(chart, grid) : undefined
    } as LineOption;
  });
}

/** A series without data that only carries the lines, so that the lines keep their own places. */
function referenceSeries(chart: TimeseriesChart): LineOption[] {
  const lines = chart.referenceLines ?? [];
  if (lines.length === 0) {
    return [];
  }
  const format = chart.axes[0].format;
  return [
    {
      type: 'line',
      xAxisIndex: MAIN,
      yAxisIndex: 0,
      data: [],
      silent: true,
      z: REFERENCE_Z,
      markLine: {
        silent: true,
        symbol: 'none',
        animation: false,
        lineStyle: { color: ChartColors.chartColor('color-text'), type: 'dashed', width: 1 },
        data: lines.map(({ value, label }, index) => ({
          name: `${label} ${formatAxisValue(value, format)}`,
          yAxis: value,
          label: {
            formatter: '{b}',
            // At alternating ends, as two percentiles are often close to each other.
            position: index % 2 === 0 ? 'insideEndTop' : 'insideStartTop',
            color: ChartColors.chartColor('color-text'),
            backgroundColor: ChartColors.withAlpha(ChartColors.chartColor('color-white'), 0.75),
            padding: [1, 4],
            fontSize: 11
          }
        }))
      }
    }
  ];
}

function tooltip(chart: TimeseriesChart): ChartOption['tooltip'] {
  return {
    ...tooltipStyle(),
    trigger: 'axis',
    formatter: (params: unknown) => {
      const points = params as AxisPoint[];
      if (points.length === 0 || chart.tooltipSuppressed?.()) {
        return '';
      }
      const rows: TooltipRow[] = points.map(point => {
        const line = chart.lines[point.seriesIndex];
        return {
          color: line.color,
          name: line.name,
          value: formatAxisValue(point.value[1], line.format)
        };
      });
      const time = chart.time.fromChartTime(points[0].value[0]);
      return tooltipHtml(chart.time.formatTime(time), rows);
    }
  };
}

export function timeseriesOption(chart: TimeseriesChart): ChartOption {
  const style = axisStyle();
  const { time, bounds, window, selectionColor } = chart;
  const timeAxis = {
    type: 'time' as const,
    min: time.toChartTime(bounds.min),
    max: time.toChartTime(bounds.max)
  };

  return {
    animation: false,
    useUTC: time.isRelative(),
    grid: [
      {
        top: MAIN_TOP,
        height: MAIN_HEIGHT,
        left: 8,
        right: 16,
        outerBoundsMode: 'same',
        outerBoundsContain: 'all'
      },
      {
        top: NAVIGATOR_TOP,
        height: NAVIGATOR_HEIGHT,
        left: NAVIGATOR_EDGE,
        right: NAVIGATOR_EDGE,
        outerBoundsMode: 'none',
        show: true,
        borderColor: ChartColors.chartColor('color-border'),
        tooltip: { show: false }
      }
    ],
    xAxis: [
      {
        ...style,
        ...timeAxis,
        gridIndex: MAIN,
        minInterval: SECOND_IN_MILLIS,
        splitLine: { show: false },
        axisLabel: {
          ...style.axisLabel,
          formatter: (value: number) => time.formatTime(time.fromChartTime(value))
        }
      },
      { ...timeAxis, gridIndex: NAVIGATOR, show: false, axisPointer: { show: false } }
    ],
    yAxis: [...mainValueAxes(chart), ...navigatorValueAxes(chart)],
    dataZoom: [
      {
        type: 'slider',
        xAxisIndex: MAIN,
        // The lines hold only the window's points, so there is nothing for the zoom to filter.
        filterMode: 'none',
        top: NAVIGATOR_TOP,
        height: NAVIGATOR_HEIGHT,
        left: NAVIGATOR_EDGE,
        right: NAVIGATOR_EDGE,
        startValue: time.toChartTime(window.start),
        endValue: time.toChartTime(window.end),
        realtime: false,
        brushSelect: true,
        showDataShadow: false,
        showDetail: false,
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        fillerColor: ChartColors.withAlpha(selectionColor, 0.15),
        handleSize: HANDLE_SIZE,
        handleStyle: { borderColor: selectionColor },
        moveHandleStyle: { color: selectionColor, opacity: 0.6 },
        emphasis: {
          handleStyle: { borderColor: selectionColor },
          moveHandleStyle: { color: selectionColor, opacity: 1 }
        },
        brushStyle: { color: ChartColors.withAlpha(selectionColor, 0.3) }
      }
    ],
    tooltip: tooltip(chart),
    series: [...series(chart, MAIN), ...series(chart, NAVIGATOR), ...referenceSeries(chart)]
  };
}

/** The window a slider position stands for; ECharts reports it in percent of the data's span. */
export function windowOfPercent(
  start: number,
  end: number,
  bounds: { min: number; max: number }
): VisibleWindow {
  const span = bounds.max - bounds.min;
  return {
    start: bounds.min + (span * start) / 100,
    end: bounds.min + (span * end) / 100
  };
}
