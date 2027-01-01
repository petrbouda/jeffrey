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

import { init, type EChartsType } from 'echarts/core';
import '@shared/charts/echarts';
import type { ChartOption } from '@shared/charts/echarts';
import { axisStyle, baseTheme } from '@shared/charts/chartTheme';
import ChartColors from '@shared/services/ChartColors';
import type { HeatmapColors } from '@/services/subsecond/HeatmapColors';
import HeatmapSelection, {
  type CellBlock,
  type SecondMillis
} from '@/services/subsecond/HeatmapSelection';
import HeatmapPoint from '@/services/subsecond/model/HeatmapPoint';
import type SubSecondData from '@/services/subsecond/model/SubSecondData';
import type SubSecondSerie from '@/services/subsecond/model/SubSecondSerie';

const MILLIS_IN_SECOND = 1000;
const DEFAULT_COLUMNS = 300;
const SECONDS_LABEL_STEP = 5;
const MILLIS_LABEL_STEP = 100;

/** Pixels per cell, and around the cells. Fixed, so that a cell looks the same at any length. */
export const CELL_SIZE = 10;
export const PLOT_TOP = 10;
const PLOT_LEFT = 40;
const PLOT_RIGHT = 10;
const PLOT_BOTTOM = 30;

/** Browsers refuse a canvas beyond these limits; a long or fine heatmap is drawn at a lower density. */
const MAX_CANVAS_SIDE = 16_384;
const MAX_CANVAS_PIXELS = 64_000_000;

const SELECTION_COLOR = 'rgba(0, 0, 0, 0.2)';

export type SelectedCallback = (start: SecondMillis, end: SecondMillis) => void;

/** One cell as a series point holds it; a difference also carries the two values it came from. */
export interface HeatmapCell {
  value: number;
  primary: number;
  secondary: number;
}

/** What tells one kind of heatmap from another: its colors and its tooltip. */
export interface HeatmapStyle {
  colors: HeatmapColors;
  tooltip: (cell: HeatmapCell, second: number, millis: string) => string;
}

/** What ECharts reports for a cell; only the fields read here. */
interface CellEvent {
  value: [number, number, number, number, number];
}

interface SeriePoint {
  x?: number;
  y?: number;
  primary?: number;
  secondary?: number;
  [index: number]: number;
}

/**
 * The sub-second heatmap: a column per second, a row per bucket within it, counted from the bottom.
 * Picking two cells selects the time between them; the next click clears the selection.
 */
export default class HeatmapGraph {
  private readonly chart: EChartsType;
  private readonly rowCount: number;

  private firstPicked: HeatmapPoint | null = null;
  private hasSelection = false;

  constructor(
    container: HTMLElement,
    data: SubSecondData,
    style: HeatmapStyle,
    private readonly selectedCallback: SelectedCallback,
    private readonly bucketMillis: number = 20
  ) {
    this.rowCount = data.series.length || MILLIS_IN_SECOND / bucketMillis;
    const columnCount = data.series[0]?.data.length || DEFAULT_COLUMNS;
    const width = PLOT_LEFT + columnCount * CELL_SIZE + PLOT_RIGHT;
    const height = PLOT_TOP + this.rowCount * CELL_SIZE + PLOT_BOTTOM;
    container.style.width = `${width}px`;
    container.style.height = `${height}px`;

    this.chart = init(container, baseTheme(), {
      renderer: 'canvas',
      width,
      height,
      devicePixelRatio: pixelRatio(width, height)
    });
    this.chart.setOption(this.option(data.series, columnCount, style));
    this.chart.on('click', params => this.onPick((params as unknown as CellEvent).value));
  }

  /** Forgets a selection, finished or not. */
  cleanup(): void {
    this.firstPicked = null;
    this.hasSelection = false;
    this.shade([]);
  }

  destroy(): void {
    this.chart.dispose();
  }

  private option(series: SubSecondSerie[], columnCount: number, style: HeatmapStyle): ChartOption {
    const axis = axisStyle();
    const seconds = Array.from({ length: columnCount }, (_, column) =>
      String(pointOf(series[0]?.data[column]).x ?? column)
    );
    const millis = Array.from({ length: this.rowCount }, (_, row) =>
      String(row * this.bucketMillis)
    );
    return {
      animation: false,
      grid: {
        left: PLOT_LEFT,
        top: PLOT_TOP,
        width: columnCount * CELL_SIZE,
        height: this.rowCount * CELL_SIZE,
        outerBoundsMode: 'none'
      },
      xAxis: {
        ...axis,
        type: 'category',
        data: seconds,
        splitLine: { show: false },
        axisLabel: { ...axis.axisLabel, interval: everyMultipleOf(SECONDS_LABEL_STEP) }
      },
      yAxis: {
        ...axis,
        type: 'category',
        data: millis,
        splitLine: { show: false },
        axisLabel: { ...axis.axisLabel, interval: everyMultipleOf(MILLIS_LABEL_STEP) }
      },
      visualMap: style.colors,
      tooltip: {
        // The heatmap scrolls inside its container, which would cut the tooltip off.
        appendTo: 'body',
        backgroundColor: 'transparent',
        borderWidth: 0,
        padding: 0,
        extraCssText: 'box-shadow: none;',
        formatter: (params: unknown) => {
          const [column, row, value, primary, secondary] = (params as CellEvent).value;
          const from = row * this.bucketMillis;
          return style.tooltip(
            { value, primary, secondary },
            column,
            `${from}-${from + this.bucketMillis}`
          );
        }
      },
      series: [
        {
          type: 'heatmap',
          data: series.flatMap((serie, row) =>
            serie.data.map((raw, column) => {
              const { y, primary, secondary } = pointOf(raw);
              return [column, row, y ?? 0, primary ?? 0, secondary ?? 0];
            })
          ),
          itemStyle: { borderColor: ChartColors.chartColor('color-white'), borderWidth: 1 },
          emphasis: { itemStyle: { borderColor: ChartColors.chartColor('color-text') } },
          // Drawn in one go: in chunks, the selection would lie under the later ones.
          progressive: 0
        }
      ]
    };
  }

  private onPick([column, row]: CellEvent['value']): void {
    if (this.hasSelection) {
      this.cleanup();
      return;
    }
    const picked = new HeatmapPoint(row, column);
    if (this.firstPicked === null) {
      this.firstPicked = picked;
      this.shade([{ fromColumn: column, toColumn: column, fromRow: row, toRow: row }]);
      return;
    }
    const selection = new HeatmapSelection(this.firstPicked, picked);
    this.firstPicked = null;
    this.hasSelection = true;
    this.shade(selection.blocks(this.rowCount));
    this.selectedCallback(
      selection.startTime(this.bucketMillis),
      selection.endTime(this.bucketMillis)
    );
  }

  /** Lays a shade over blocks of cells; part of the chart, so it scrolls with the cells. */
  private shade(blocks: CellBlock[]): void {
    this.chart.setOption(
      {
        graphic: {
          elements: blocks.map(block => ({
            type: 'rect',
            silent: true,
            z: 10,
            shape: this.pixels(block),
            style: { fill: SELECTION_COLOR }
          }))
        }
      },
      { replaceMerge: ['graphic'] }
    );
  }

  private pixels(block: CellBlock): { x: number; y: number; width: number; height: number } {
    return {
      x: PLOT_LEFT + block.fromColumn * CELL_SIZE,
      y: PLOT_TOP + (this.rowCount - 1 - block.toRow) * CELL_SIZE,
      width: (block.toColumn - block.fromColumn + 1) * CELL_SIZE,
      height: (block.toRow - block.fromRow + 1) * CELL_SIZE
    };
  }
}

/** A cell arrives as `[x, y]` from the backend and as `{x, y, primary, secondary}` from a difference. */
function pointOf(raw: unknown): { x?: number; y?: number; primary?: number; secondary?: number } {
  const point = (raw ?? {}) as SeriePoint;
  return {
    x: point.x ?? point[0],
    y: point.y ?? point[1],
    primary: point.primary,
    secondary: point.secondary
  };
}

function everyMultipleOf(step: number): (index: number, label: string) => boolean {
  return (_, label) => Number(label) % step === 0;
}

/** The density of the canvas: the screen's, or lower where the browser's limits ask for it. */
export function pixelRatio(
  width: number,
  height: number,
  screen: number = window.devicePixelRatio || 1
): number {
  return Math.min(
    screen,
    MAX_CANVAS_SIDE / Math.max(width, height),
    Math.sqrt(MAX_CANVAS_PIXELS / (width * height))
  );
}
