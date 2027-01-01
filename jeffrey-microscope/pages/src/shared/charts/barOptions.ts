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
import { axisStyle, bottomLegend, tooltipHtml, tooltipStyle } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';

const GRID = { left: 12, right: 24, top: 28, bottom: 12, outerBoundsMode: 'same' } as const;
const CATEGORY_NAME_GAP = 32;
const VALUE_NAME_GAP = 56;
const BAR_RADIUS = 4;
const LEGEND_HEIGHT = 36;
const VALUE_LABEL_FONT_SIZE = 11;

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

export interface ColumnChart extends BarChartDescription {
  bars: Bar[];
  color: string;
  categoryTitle: string;
  valueTitle: string;
  /** Writes each bar's value above it. */
  showValues?: boolean;
}

export interface StackedBytesChart {
  categories: string[];
  series: { name: string; values: number[] }[];
  categoryTitle: string;
  valueTitle: string;
  formatAxis: Format;
  format: Format;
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

/** Vertical bars, one per category: a distribution over ranges. */
export function columnOption(chart: ColumnChart): ChartOption {
  return {
    animation: false,
    grid: GRID,
    tooltip: barTooltip(chart.format),
    xAxis: categoryAxis(
      chart.bars.map(bar => bar.label),
      chart.categoryTitle
    ),
    yAxis: valueAxis(chart.valueTitle, value => Math.round(value).toString()),
    series: [
      {
        type: 'bar',
        name: chart.seriesName,
        data: chart.bars.map(bar => bar.value),
        barWidth: '70%',
        itemStyle: { color: chart.color, borderRadius: [BAR_RADIUS, BAR_RADIUS, 0, 0] },
        label: {
          show: chart.showValues ?? false,
          position: 'top',
          color: ChartColors.chartColor('color-text'),
          fontSize: VALUE_LABEL_FONT_SIZE
        }
      }
    ]
  };
}

/** Vertical bars of bytes split into one segment per series, with a legend that switches series off. */
export function stackedBytesOption(chart: StackedBytesChart): ChartOption {
  const highestStack = Math.max(
    0,
    ...chart.categories.map((_, index) =>
      chart.series.reduce((sum, series) => sum + series.values[index], 0)
    )
  );
  return {
    animation: false,
    color: ChartColors.chartPalette(),
    grid: { ...GRID, bottom: LEGEND_HEIGHT },
    legend: bottomLegend(),
    tooltip: barTooltip(chart.format),
    xAxis: categoryAxis(chart.categories, chart.categoryTitle),
    yAxis: { ...valueAxis(chart.valueTitle, chart.formatAxis), ...byteScale(highestStack) },
    series: chart.series.map(series => ({
      type: 'bar',
      stack: 'total',
      name: series.name,
      data: series.values,
      barWidth: '70%'
    }))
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
