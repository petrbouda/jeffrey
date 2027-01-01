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
import { escapeHtml } from '@shared/services/HtmlEscape';

/** The size of an axis's text, in pixels. */
const AXIS_FONT_SIZE = 11;
const AXIS_TITLE_FONT_SIZE = 12;
const TOOLTIP_FONT_SIZE = 12;

/** ECharts' tooltip is an HTML box, so it takes the design tokens as they are. */
const TOOLTIP_CSS = 'border-radius: var(--radius-md); box-shadow: var(--shadow-md);';

/** What every chart starts from: the page's own font, which text in an SVG or canvas does not inherit. */
export function baseTheme(): { textStyle: { fontFamily: string } } {
  return { textStyle: { fontFamily: getComputedStyle(document.body).fontFamily } };
}

/** A legend along the bottom; a click on a name switches its series off and on. */
export function bottomLegend() {
  return {
    type: 'scroll',
    bottom: 0,
    icon: 'circle',
    itemWidth: 10,
    itemHeight: 10,
    textStyle: { color: ChartColors.chartColor('color-text'), fontSize: AXIS_TITLE_FONT_SIZE }
  } as const;
}

/** The look every axis shares: muted text, no ticks, light grid lines. */
export function axisStyle(): {
  axisLabel: { color: string; fontSize: number; hideOverlap: boolean };
  axisLine: { lineStyle: { color: string } };
  axisTick: { show: boolean };
  splitLine: { lineStyle: { color: string } };
  nameTextStyle: { color: string; fontSize: number; fontWeight: 'bold' };
} {
  const text = ChartColors.chartColor('color-text-muted');
  const line = ChartColors.chartColor('color-border');
  return {
    axisLabel: { color: text, fontSize: AXIS_FONT_SIZE, hideOverlap: true },
    axisLine: { lineStyle: { color: line } },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: line } },
    nameTextStyle: { color: text, fontSize: AXIS_TITLE_FONT_SIZE, fontWeight: 'bold' }
  };
}

/** The tooltip's box in Jeffrey's look. */
export function tooltipStyle(): {
  backgroundColor: string;
  borderColor: string;
  extraCssText: string;
  textStyle: { color: string; fontSize: number };
  confine: boolean;
} {
  return {
    backgroundColor: ChartColors.chartColor('color-white'),
    borderColor: ChartColors.chartColor('color-border'),
    extraCssText: TOOLTIP_CSS,
    textStyle: { color: ChartColors.chartColor('color-text'), fontSize: TOOLTIP_FONT_SIZE },
    confine: true
  };
}

/** One line of a tooltip: a colored dot, what it is, and its value already formatted. */
export interface TooltipRow {
  color: string;
  name: string;
  value: string;
}

/** The body of a tooltip. The title, names and values may come out of a recording: all are escaped. */
export function tooltipHtml(title: string, rows: TooltipRow[]): string {
  const lines = rows.map(
    row =>
      '<div class="chart-tip-row">' +
      `<span class="chart-tip-dot" style="background-color: ${row.color}"></span>` +
      `<span>${escapeHtml(row.name)}</span><strong>${escapeHtml(row.value)}</strong></div>`
  );
  return `<div class="chart-tip-title">${escapeHtml(title)}</div>${lines.join('')}`;
}
