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
import { axisStyle, bottomLegend, tooltipHtml, tooltipStyle } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';

const LEGEND_HEIGHT = 36;
const LINE_WIDTH = 2;

type Format = (value: number) => string;

/** Any number of lines over one numeric axis, such as elapsed time. */
export interface LineChartDescription {
  series: { name: string; data: number[][] }[];
  xTitle: string;
  yTitle: string;
  formatX: Format;
  formatY: Format;
}

/** What ECharts hands the axis tooltip for one series; only the fields read here. */
interface AxisPoint {
  seriesName: string;
  color: string;
  value: [number, number];
}

/**
 * Lines with a legend that switches them off, and a zoom along x that fits the value axis to what it
 * shows. The zoom is drawn by dragging once {@link SELECT_ZOOM} is dispatched.
 */
export function lineOption(chart: LineChartDescription): ChartOption {
  const style = axisStyle();
  return {
    animation: false,
    color: ChartColors.chartPalette(),
    grid: { left: 24, right: 24, top: 12, bottom: LEGEND_HEIGHT + 24, outerBoundsMode: 'same' },
    legend: bottomLegend(),
    tooltip: {
      ...tooltipStyle(),
      trigger: 'axis',
      formatter: (params: unknown) => {
        const points = params as AxisPoint[];
        return tooltipHtml(
          chart.formatX(points[0].value[0]),
          points.map(point => ({
            color: point.color,
            name: point.seriesName,
            value: chart.formatY(point.value[1])
          }))
        );
      }
    },
    // Only carries the drag-to-zoom gesture; its own buttons stay out of sight.
    toolbox: {
      itemSize: 0,
      showTitle: false,
      feature: { dataZoom: { yAxisIndex: 'none', filterMode: 'filter' } }
    },
    dataZoom: [{ type: 'inside', filterMode: 'filter', disabled: true }],
    xAxis: {
      ...style,
      type: 'value',
      min: 'dataMin',
      max: 'dataMax',
      name: chart.xTitle,
      nameLocation: 'middle',
      splitLine: { show: false },
      axisLabel: { ...style.axisLabel, formatter: chart.formatX }
    },
    yAxis: {
      ...style,
      type: 'value',
      name: chart.yTitle,
      nameLocation: 'middle',
      nameRotate: 90,
      axisLabel: { ...style.axisLabel, formatter: chart.formatY }
    },
    series: chart.series.map(series => ({
      type: 'line',
      name: series.name,
      data: series.data,
      showSymbol: false,
      smooth: 0.3,
      smoothMonotone: 'x',
      lineStyle: { width: LINE_WIDTH }
    }))
  };
}

/** Turns dragging over a {@link lineOption} chart into a zoom of the dragged range. */
export const SELECT_ZOOM = {
  type: 'takeGlobalCursor',
  key: 'dataZoomSelect',
  dataZoomSelectActive: true
};

/** Shows the whole x axis again. */
export const RESET_ZOOM = { type: 'dataZoom', start: 0, end: 100 };
