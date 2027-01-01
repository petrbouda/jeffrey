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

import ChartColors from '@shared/services/ChartColors';
import { CELL_SIZE, PLOT_TOP, pixelRatio } from '@/services/subsecond/HeatmapGraph';

/**
 * Renders the pinned "Σ per bucket" bar profile for the SubSecond heatmap: one horizontal bar per
 * 20 ms bucket, whose length is the sum of that bucket across all seconds. It lives to the LEFT of,
 * and outside, the horizontally-scrolling heatmap so it stays visible. The colorbar legend lives
 * below the heatmap (see SubSecondComponent), not here.
 *
 * The bars line up with the heatmap's rows because both are laid out from the same fixed cell size.
 */
export const MARGINAL_WIDTH = 64;

const BAR_ALPHA = 0.55;

export default class MarginalRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  render(rowSums: number[]) {
    const max = rowSums.reduce((highest, value) => Math.max(highest, value), 0);
    const height = PLOT_TOP + rowSums.length * CELL_SIZE;
    const dpr = pixelRatio(MARGINAL_WIDTH, height);
    this.canvas.style.width = MARGINAL_WIDTH + 'px';
    this.canvas.style.height = height + 'px';
    this.canvas.width = Math.round(MARGINAL_WIDTH * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (max <= 0) {
      return;
    }

    const barBase = MARGINAL_WIDTH - 4; // bars grow left from the heatmap edge
    const barSpace = barBase - 4;
    this.ctx.fillStyle = ChartColors.withAlpha(
      ChartColors.chartColor('color-subsecond-cell'),
      BAR_ALPHA
    );
    rowSums.forEach((sum, row) => {
      const width = (sum / max) * barSpace;
      const top = height - (row + 1) * CELL_SIZE;
      this.ctx.fillRect(barBase - width, top + 0.5, width, CELL_SIZE - 1);
    });
  }
}
