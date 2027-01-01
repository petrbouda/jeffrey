<!--
  - Jeffrey
  - Copyright (C) 2024 Petr Bouda
  -
  - Licensed under the Apache License, Version 2.0 (the "License");
  - you may not use this file except in compliance with the License.
  - You may obtain a copy of the License at
  -
  -     https://www.apache.org/licenses/LICENSE-2.0
  -
  - Unless required by applicable law or agreed to in writing, software
  - distributed under the License is distributed on an "AS IS" BASIS,
  - WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  - See the License for the specific language governing permissions and
  - limitations under the License.
  -->

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import HeatmapGraph, {
  type HeatmapStyle,
  type SelectedCallback
} from '@/services/subsecond/HeatmapGraph';
import { absoluteColors, differenceColors } from '@/services/subsecond/HeatmapColors';
import type { SecondMillis } from '@/services/subsecond/HeatmapSelection';
import HeatmapTooltip from '@/services/subsecond/HeatmapTooltip';
import DifferenceHeatmapTooltip from '@/services/subsecond/DifferenceHeatmapTooltip';
import MessageBus from '@/services/MessageBus';
import SubSecondDataProvider from '@/services/subsecond/SubSecondDataProvider';
import TimeRange from '@/services/api/model/TimeRange';
import { computeDifference } from '@/services/subsecond/SubSecondDifferenceUtils';
import SubSecondData from '@/services/subsecond/model/SubSecondData';
import MarginalRenderer from '@/services/subsecond/MarginalRenderer';
import ChartColors from '@shared/services/ChartColors';
import EventTypes from '@/services/EventTypes';
import FormattingService from '@shared/services/FormattingService';

const props = defineProps<{
  primaryDataProvider: SubSecondDataProvider;
  primarySelectedCallback: SelectedCallback;
  secondaryDataProvider: SubSecondDataProvider | null;
  secondarySelectedCallback: SelectedCallback | null;
  tooltip: HeatmapTooltip;
  eventType: string;
  useWeight: boolean;
  bucketSizeMs?: number;
  initialTimeRange?: TimeRange;
}>();

const primaryContainer = ref<HTMLElement | null>(null);
const secondaryContainer = ref<HTMLElement | null>(null);
const differenceContainer = ref<HTMLElement | null>(null);

// The heatmaps on screen: one, or the two of an absolute comparison.
let heatmaps: HeatmapGraph[] = [];

const initialized = ref(false);
const mode = ref<'absolute' | 'difference'>('difference');

// Cached data for mode switching
let cachedPrimaryData: SubSecondData | null = null;
let cachedSecondaryData: SubSecondData | null = null;
let currentTimeRange: TimeRange | undefined = undefined;

const isDifferential = props.secondaryDataProvider !== null;

// Marginal ("Σ per bucket") bars + value colorbar — only for the single-heatmap (non-differential) view.
const COLORBAR_BINS = 6;
const showMarginal = !isDifferential;
const marginalCanvas = ref<HTMLCanvasElement | null>(null);
const colorbarCanvas = ref<HTMLCanvasElement | null>(null);
let marginalMax = 0;

function computeRowSums(data: SubSecondData): number[] {
  return data.series.map(serie => {
    let sum = 0;
    for (const point of serie.data as any[]) {
      sum += point?.y ?? point?.[1] ?? 0;
    }
    return sum;
  });
}

function marginalValueMeta(): { label: string; format: (value: number) => string } {
  if (EventTypes.isAllocationEventType(props.eventType) && props.useWeight) {
    return { label: 'allocated', format: (value: number) => FormattingService.formatBytes(value) };
  }
  if (EventTypes.isBlockingEventType(props.eventType) && props.useWeight) {
    return {
      label: 'blocked time',
      format: (value: number) => FormattingService.formatDuration(value)
    };
  }
  return { label: 'samples', format: (value: number) => FormattingService.formatNumber(value) };
}

function parseRgb(hex: string): [number, number, number] {
  let normalized = hex.replace('#', '');
  if (normalized.length === 3) {
    normalized = normalized
      .split('')
      .map(ch => ch + ch)
      .join('');
  }
  const num = parseInt(normalized, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

// Value colorbar under the heatmap: stepped swatches (white -> cell hue) with bin-boundary labels.
function renderColorbar() {
  if (!showMarginal) {
    return;
  }
  const canvas = colorbarCanvas.value;
  if (canvas == null) {
    return;
  }
  const format = marginalValueMeta().format;
  const cssWidth = 384;
  const cssHeight = 40;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.width = cssWidth + 'px';
  canvas.style.height = cssHeight + 'px';
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const cell = parseRgb(ChartColors.chartColor('color-subsecond-cell'));
  const white = parseRgb(ChartColors.chartColor('color-white'));
  const border = ChartColors.chartColor('color-border');
  const text = ChartColors.chartColor('color-text');

  const x = 14;
  const y = 6;
  const h = 14;
  const w = cssWidth - x - 24;
  const binWidth = w / COLORBAR_BINS;

  for (let i = 0; i < COLORBAR_BINS; i++) {
    ctx.fillStyle = mixRgb(white, cell, (i + 1) / COLORBAR_BINS);
    ctx.fillRect(x + i * binWidth, y, binWidth - 1, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + i * binWidth + 0.5, y + 0.5, binWidth - 1, h - 1);
  }

  ctx.fillStyle = text;
  ctx.font = '600 10px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= COLORBAR_BINS; i++) {
    ctx.fillText(
      format(Math.round((marginalMax * i) / COLORBAR_BINS)),
      x + i * binWidth,
      y + h + 5
    );
  }
}

// Wrapper to add time range offset to selection callbacks
function createOffsetCallback(callback: SelectedCallback | null): SelectedCallback {
  return (startTime: SecondMillis, endTime: SecondMillis) => {
    // A zoomed heatmap counts its seconds from the start of the zoom.
    const offsetMs = currentTimeRange?.start ?? 0;
    callback?.(shifted(startTime, offsetMs), shifted(endTime, offsetMs));
  };
}

function shifted([second, millis]: SecondMillis, offsetMs: number): SecondMillis {
  const total = second * 1000 + millis + offsetMs;
  return [Math.floor(total / 1000), total % 1000];
}

onMounted(() => {
  initializeHeatmaps(props.initialTimeRange);
  MessageBus.on(MessageBus.SUBSECOND_SELECTION_CLEAR, clearSelections);
});

// Watch for mode changes
watch(mode, () => {
  if (isDifferential && cachedPrimaryData && cachedSecondaryData) {
    renderComparison(cachedPrimaryData, cachedSecondaryData);
  }
});

onUnmounted(() => {
  MessageBus.off(MessageBus.SUBSECOND_SELECTION_CLEAR, clearSelections);
  destroyHeatmaps();
});

function clearSelections() {
  heatmaps.forEach(heatmap => heatmap.cleanup());
}

function destroyHeatmaps() {
  heatmaps.forEach(heatmap => heatmap.destroy());
  heatmaps = [];
}

const initializeHeatmaps = (timeRange?: TimeRange) => {
  destroyHeatmaps();
  initialized.value = false;
  currentTimeRange = timeRange;

  if (props.secondaryDataProvider == null) {
    props.primaryDataProvider
      .provide(timeRange)
      .then(subSecondData => {
        drawHeatmap(
          primaryContainer.value,
          subSecondData,
          absoluteStyle(subSecondData.maxvalue),
          props.primarySelectedCallback
        );

        if (showMarginal && marginalCanvas.value) {
          new MarginalRenderer(marginalCanvas.value).render(computeRowSums(subSecondData));
          marginalMax = subSecondData.maxvalue;
          renderColorbar();
        }
      })
      .catch(error => console.error('Error loading primary heatmap data:', error))
      .finally(() => (initialized.value = true));
  } else {
    downloadAndProcessHeatmaps(timeRange);
  }
};

function reloadWithTimeRange(timeRange?: TimeRange) {
  initializeHeatmaps(timeRange);
}

defineExpose({
  reloadWithTimeRange
});

function downloadAndProcessHeatmaps(timeRange?: TimeRange) {
  Promise.all([
    props.primaryDataProvider.provide(timeRange),
    props.secondaryDataProvider?.provide(timeRange)
  ])
    .then(([primaryData, secondaryData]) => {
      if (!primaryData || !secondaryData) {
        throw new Error('Failed to load heatmap data');
      }

      // Cache the data for mode switching
      cachedPrimaryData = primaryData;
      cachedSecondaryData = secondaryData;

      renderComparison(primaryData, secondaryData);
    })
    .catch(error => console.error('Error loading heatmap data:', error))
    .finally(() => (initialized.value = true));
}

function renderComparison(primaryData: SubSecondData, secondaryData: SubSecondData) {
  destroyHeatmaps();
  if (mode.value === 'difference') {
    renderDifferenceHeatmap(primaryData, secondaryData);
  } else {
    renderAbsoluteHeatmaps(primaryData, secondaryData);
  }
}

function drawHeatmap(
  container: HTMLElement | null,
  data: SubSecondData,
  style: HeatmapStyle,
  callback: SelectedCallback | null
) {
  // Null once the component was left while its data was loading.
  if (container) {
    heatmaps.push(
      new HeatmapGraph(container, data, style, createOffsetCallback(callback), props.bucketSizeMs)
    );
  }
}

function absoluteStyle(maxValue: number): HeatmapStyle {
  return {
    colors: absoluteColors(maxValue),
    tooltip: (cell, second, millis) => props.tooltip.generate(cell.value, second, millis)
  };
}

function renderAbsoluteHeatmaps(primaryData: SubSecondData, secondaryData: SubSecondData) {
  // One scale for both, so that the same color means the same value.
  const style = absoluteStyle(Math.max(primaryData.maxvalue, secondaryData.maxvalue));
  drawHeatmap(primaryContainer.value, primaryData, style, props.primarySelectedCallback);
  drawHeatmap(secondaryContainer.value, secondaryData, style, props.secondarySelectedCallback);
}

function renderDifferenceHeatmap(primaryData: SubSecondData, secondaryData: SubSecondData) {
  const { data, minValue, maxValue } = computeDifference(primaryData, secondaryData);
  const tooltip = new DifferenceHeatmapTooltip(props.eventType, props.useWeight);
  const style: HeatmapStyle = {
    colors: differenceColors(minValue, maxValue),
    tooltip: ({ value, primary, secondary }, second, millis) =>
      tooltip.generate(value, primary, secondary, second, millis)
  };
  drawHeatmap(differenceContainer.value, data, style, props.primarySelectedCallback);
}
</script>

<template>
  <!-- Toggle buttons for differential mode -->
  <div v-if="isDifferential" class="d-flex justify-content-center mb-2">
    <div class="btn-group" role="group">
      <button
        type="button"
        :class="['btn', 'btn-sm', mode === 'difference' ? 'btn-primary' : 'btn-outline-primary']"
        @click="mode = 'difference'"
      >
        Difference
      </button>
      <button
        type="button"
        :class="['btn', 'btn-sm', mode === 'absolute' ? 'btn-primary' : 'btn-outline-primary']"
        @click="mode = 'absolute'"
      >
        Absolute
      </button>
    </div>
  </div>

  <!-- Bootstrap Spinner Preloader -->
  <div v-show="!initialized">
    <div
      id="preloaderComponent"
      class="d-flex justify-content-center align-items-center"
      style="min-height: 200px"
    >
      <div class="spinner-border text-primary" role="status">
        <span class="visually-hidden">Loading...</span>
      </div>
      <span class="ms-2">Loading data...</span>
    </div>
  </div>

  <div class="subsecond-stage">
    <!-- Pinned Σ-per-bucket bars (outside the horizontal scroll) -->
    <div v-if="showMarginal" class="subsecond-marginal">
      <canvas ref="marginalCanvas"></canvas>
    </div>

    <div class="subsecond-main">
      <div class="heatmap-container" style="overflow-x: scroll">
        <!-- Difference heatmap (shown in difference mode) -->
        <div v-show="mode === 'difference' && isDifferential" ref="differenceContainer"></div>

        <!-- Absolute heatmaps (shown in absolute mode or non-differential) -->
        <div v-show="mode === 'absolute' || !isDifferential" ref="primaryContainer"></div>
        <div v-show="mode === 'absolute' && isDifferential" ref="secondaryContainer"></div>
      </div>

      <!-- Value colorbar legend, below the heatmap -->
      <div v-if="showMarginal" class="subsecond-colorbar">
        <canvas ref="colorbarCanvas"></canvas>
      </div>
    </div>
  </div>

  <!-- Fixed centered legend for difference mode -->
  <div v-if="isDifferential && mode === 'difference'" class="heatmap-legend">
    <div class="legend-item">
      <span class="legend-color" style="background-color: #155724"></span>
      <span class="legend-label">Large Decrease</span>
    </div>
    <div class="legend-item">
      <span class="legend-color" style="background-color: #28a745"></span>
      <span class="legend-label">Decrease</span>
    </div>
    <div class="legend-item">
      <span class="legend-color" style="background-color: #e6e6e6; border: 1px solid #ccc"></span>
      <span class="legend-label">No Change</span>
    </div>
    <div class="legend-item">
      <span class="legend-color" style="background-color: #dc3545"></span>
      <span class="legend-label">Increase</span>
    </div>
    <div class="legend-item">
      <span class="legend-color" style="background-color: #721c24"></span>
      <span class="legend-label">Large Increase</span>
    </div>
  </div>
</template>

<style>
.p-dialog {
  box-shadow: none;
}
</style>

<style scoped lang="scss">
/* Marginal ("Σ per bucket") panel — pinned left, outside the heatmap's horizontal scroll */
.subsecond-stage {
  display: flex;
  align-items: flex-start;
  width: 100%;
}

.subsecond-main {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.subsecond-stage .heatmap-container {
  min-width: 0;
}

.subsecond-marginal {
  flex: none;
  background-color: var(--color-white);
  margin-right: 10px;
}

.subsecond-marginal canvas {
  display: block;
}

.subsecond-colorbar {
  padding: 8px 0 0 36px;
}

.subsecond-colorbar canvas {
  display: block;
}

/* Bootstrap preloader styles */
#preloaderComponent {
  background-color: var(--color-white);
  min-height: 200px;
  transition: all 0.3s ease;
}

#preloaderComponent .spinner-border {
  color: var(--color-primary);
  width: 2rem;
  height: 2rem;
}

#preloaderComponent span {
  color: var(--color-text);
  font-weight: 500;
}

.heatmap-legend {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 20px;
  padding: 12px 0;
  background-color: var(--color-white);
  position: sticky;
  left: 0;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.legend-color {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  flex-shrink: 0;
}

.legend-label {
  font-size: 0.8rem;
  color: var(--color-text);
  white-space: nowrap;
}
</style>
