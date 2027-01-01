<!--
  - Jeffrey
  - Copyright (C) 2026 Petr Bouda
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

<template>
  <LoadingIndicator v-if="isLoading" text="Generating Timeseries..." />
  <div v-if="hasRenderableData" v-show="!isLoading" class="time-series-chart">
    <div class="chart-content">
      <!-- The main chart above, the navigator of the whole recording below it -->
      <div class="chart-canvas" @wheel="onWheel">
        <ChartView
          ref="chartView"
          :option="option"
          :height="TIMESERIES_HEIGHT"
          @datazoom="onZoom"
          @mouseover="onMarkerOver"
          @mousemove="onMarkerMove"
          @mouseout="onMarkerOut"
        />
        <button
          class="reset-zoom-btn reset-zoom-btn-corner"
          title="Select entire range"
          @click="onSelectEntireRange"
        >
          <i class="bi bi-arrows-angle-expand"></i>
        </button>
      </div>

      <!-- Time range display -->
      <div class="time-labels">
        <span class="time-label-start">{{ timeConverter.formatTime(bounds.min) }}</span>
        <span class="time-label-center">
          Showing: {{ timeConverter.formatTimeRange(visibleWindow.start, visibleWindow.end) }}
          <span class="zoom-hint">Shift + scroll to zoom</span>
        </span>
        <span class="time-label-end">{{ timeConverter.formatTime(bounds.max) }}</span>
      </div>

      <!-- Title with colored icons -->
      <div class="graph-title">
        <div v-for="entry in titles" :key="entry.name" class="graph-title-item">
          <span class="graph-title-icon" :style="`background-color: ${entry.color};`"></span>
          <span class="graph-title-text">{{ entry.name }}</span>
        </div>
      </div>
    </div>

    <!-- Hover tooltip of the event markers, whose body is HTML the caller prepared -->
    <div v-show="hoveredMarker" ref="annoTip" class="tsc-anno-tip">
      <div v-html="hoveredMarker?.tooltipHtml ?? ''"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import ChartColors from '@shared/services/ChartColors.ts';
import ChartView from '@shared/components/ChartView.vue';
import GraphUpdater from '@/services/flamegraphs/updater/GraphUpdater';
import TimeseriesData from '@/services/timeseries/model/TimeseriesData';
import TimeRange from '@/services/api/model/TimeRange';
import LoadingIndicator from '@shared/components/LoadingIndicator.vue';
import AxisFormatType from '@/services/timeseries/AxisFormatType.ts';
import TimeConverter, { type TimeUnit } from '@/services/timeseries/TimeConverter.ts';
import {
  clampWindow,
  initialVisibleWindow,
  zoomWindow,
  type VisibleWindow
} from '@/services/timeseries/InitialVisibleWindow';
import {
  MAIN_CHART_BOTTOM,
  TIMESERIES_HEIGHT,
  timeseriesOption,
  windowOfPercent,
  type ReferenceLine,
  type TimeseriesKind,
  type TimeseriesLine,
  type ValueAxis
} from '@/services/timeseries/TimeseriesOption';
import { profileStore } from '@/stores/profileStore';

// A vertical marker drawn on the main chart at time `x` (data units), with a small chip
// label and an optional hover tooltip body (raw HTML). Used e.g. to mark deadlocks.
export interface ChartAnnotation {
  x: number;
  label: string;
  color?: string;
  tooltipHtml?: string;
}

// A named data series for the N-series stacked mode. Use this (instead of the fixed
// primary/secondary/tertiary channels) when a chart has an arbitrary number of series —
// e.g. NMT committed bytes per category. When `seriesData` is provided it takes precedence
// over the primary/secondary/tertiary props.
export interface ChartSeries {
  name: string;
  data: number[][];
  color?: string;
}

// Define props
const props = defineProps<{
  primaryData?: number[][];
  secondaryData?: number[][];
  tertiaryData?: number[][];
  seriesData?: ChartSeries[];
  searchData?: number[][];
  primaryTitle?: string;
  secondaryTitle?: string;
  tertiaryTitle?: string;
  secondaryUnit?: string;
  visibleMinutes?: number;
  independentSecondaryAxis?: boolean;
  primaryAxisType?: AxisFormatType;
  secondaryAxisType?: AxisFormatType;
  tertiaryAxisType?: AxisFormatType;
  stacked?: boolean;
  primaryColor?: string;
  secondaryColor?: string;
  tertiaryColor?: string;
  showPoints?: boolean;
  chartType?: 'area' | 'bar'; // Chart type: 'area' (default) or 'bar'
  timeUnit?: TimeUnit;
  zoomEnabled?: boolean; // Whether to emit time range updates on brush selection
  graphUpdater?: GraphUpdater; // Optional: When provided, component manages data internally
  fixedWindowMinutes?: number; // Optional: When provided, selection window is fixed to this many minutes
  referenceLines?: ReferenceLine[]; // Optional: horizontal lines at values of the primary series
  xAnnotations?: ChartAnnotation[]; // Optional: vertical event markers on the main chart
}>();

// Define emits
const emit = defineEmits<{
  'update:timeRange': [payload: { start: number; end: number; isZoomed: boolean }];
}>();

// Search highlight color
const searchHighlightColor = ChartColors.chartColor('highlight');

const kind = computed<TimeseriesKind>(() => {
  if (props.showPoints) {
    return 'scatter';
  }
  return props.chartType ?? 'area';
});

// Internal data refs (used when graphUpdater is provided)
const internalPrimaryData = ref<number[][]>([]);
const internalSecondaryData = ref<number[][] | undefined>(undefined);
const internalTertiaryData = ref<number[][] | undefined>(undefined);
const internalSearchData = ref<number[][] | undefined>(undefined);
const isLoading = ref(false);

// Extract primary data from TimeseriesData (first series)
const extractPrimaryTimeseriesData = (data: TimeseriesData): number[][] => {
  if (data.series && data.series.length > 0) {
    return data.series[0].data;
  }
  return [];
};

// Extract secondary data from TimeseriesData (second series, for differential mode)
const extractSecondaryTimeseriesData = (data: TimeseriesData): number[][] | undefined => {
  if (data.series && data.series.length > 1) {
    return data.series[1].data;
  }
  return undefined;
};

// Extract tertiary data from TimeseriesData (third series)
const extractTertiaryTimeseriesData = (data: TimeseriesData): number[][] | undefined => {
  if (data.series && data.series.length > 2) {
    return data.series[2].data;
  }
  return undefined;
};

// Computed to use either props data or internal data (when graphUpdater is used)
const effectivePrimaryData = computed(() =>
  props.graphUpdater ? internalPrimaryData.value : props.primaryData
);
const effectiveSecondaryData = computed(() =>
  props.graphUpdater ? internalSecondaryData.value : props.secondaryData
);
const effectiveTertiaryData = computed(() =>
  props.graphUpdater ? internalTertiaryData.value : props.tertiaryData
);
const effectiveSearchData = computed(() =>
  props.graphUpdater ? internalSearchData.value : props.searchData
);

const DEFAULT_VISIBLE_MINUTES = 15;
/** A selection is reported once the pointer has rested this long, so that a drag loads the flamegraph once. */
const SELECTION_DEBOUNCE_MILLIS = 300;
/** A selection covering more than this share of the recording counts as the whole of it. */
const WHOLE_RANGE_SHARE = 0.99;
const SHORTEST_SPAN_MILLIS = 1000;
/** The wheel stops zooming in here, where a chart with a point per second has nothing more to show. */
const SHORTEST_WHEEL_SPAN_MILLIS = 2000;
/** How much one pixel of scrolling zooms, and the most a single event may count for. */
const WHEEL_SENSITIVITY = 0.002;
const MAX_WHEEL_STEP = 120;
const PIXELS_PER_WHEEL_LINE = 40;
const MARKER_TOOLTIP_OFFSET = 14;

// Colors
const primaryColor = props.primaryColor || ChartColors.chartColor('primary');
const secondaryColor = props.secondaryColor || ChartColors.chartColor('secondary');
const tertiaryColor = props.tertiaryColor || ChartColors.chartColor('color-danger');
const annotationColor = ChartColors.chartColor('secondary'); // default marker color (danger red)

// Palette for the N-series stacked mode (`seriesData`). Applied per-index when a series does
// not carry its own color. Starts with the single/dual/triple-series defaults for visual parity.
const multiSeriesPalette = [primaryColor, ...ChartColors.chartPalette().slice(1)];

// True when the chart is driven by an arbitrary list of series rather than the fixed
// primary/secondary/tertiary channels.
const isMultiSeries = computed(() => !!props.seriesData && props.seriesData.length > 0);

// Series resolved with a concrete color (own color, else palette by index).
const resolvedSeries = computed(() =>
  (props.seriesData ?? []).map((serie, index) => ({
    name: serie.name,
    data: serie.data,
    color: serie.color ?? multiSeriesPalette[index % multiSeriesPalette.length]
  }))
);

const timeConverter = computed(() => new TimeConverter(props.timeUnit));

const lines = computed<TimeseriesLine[]>(() => {
  const channels: (Omit<TimeseriesLine, 'data'> & { data?: number[][] })[] = isMultiSeries.value
    ? // Every series of the list shares the primary axis type (e.g. all bytes).
      resolvedSeries.value.map(serie => ({ ...serie, format: props.primaryAxisType }))
    : [
        {
          name: props.primaryTitle || 'Primary',
          data: effectivePrimaryData.value,
          color: primaryColor,
          format: props.primaryAxisType
        },
        {
          name: props.secondaryTitle || 'Secondary',
          data: effectiveSecondaryData.value,
          color: secondaryColor,
          format: props.secondaryAxisType || props.primaryAxisType,
          onSecondaryAxis: props.independentSecondaryAxis
        },
        {
          name: props.tertiaryTitle || 'Tertiary',
          data: effectiveTertiaryData.value,
          color: tertiaryColor,
          format: props.tertiaryAxisType || props.primaryAxisType
        },
        {
          name: 'Search Results',
          data: effectiveSearchData.value,
          color: searchHighlightColor,
          format: props.primaryAxisType,
          overlay: true
        }
      ];
  return channels.flatMap(({ data, ...line }) =>
    data && data.length > 0 ? [{ ...line, data }] : []
  );
});

const hasRenderableData = computed(() => lines.value.length > 0);

const axes = computed<[ValueAxis] | [ValueAxis, ValueAxis]>(() => {
  const primary = { title: props.primaryTitle || 'Primary', format: props.primaryAxisType };
  if (!lines.value.some(line => line.onSecondaryAxis)) {
    return [primary];
  }
  return [primary, { title: props.secondaryTitle || 'Secondary', format: props.secondaryAxisType }];
});

// What the strip under the chart names: the list's series, or the channels that were given a title.
const titles = computed(() => {
  if (isMultiSeries.value) {
    return resolvedSeries.value.map(({ name, color }) => ({ name, color }));
  }
  return [
    { name: props.primaryTitle, color: primaryColor },
    { name: props.secondaryTitle, color: secondaryColor },
    { name: props.tertiaryTitle, color: tertiaryColor }
  ].filter(entry => entry.name);
});

// ---- The visible window ---------------------------------------------------------

/** The first and last time of the data, in its time unit; a lone sample still gets a second to sit in. */
const bounds = computed(() => {
  let min = Infinity;
  let max = -Infinity;
  for (const line of lines.value) {
    for (const [time] of line.data) {
      min = Math.min(min, time);
      max = Math.max(max, time);
    }
  }
  const start = min <= max ? min : 0;
  return {
    min: start,
    max: Math.max(max, start + timeConverter.value.fromChartTime(SHORTEST_SPAN_MILLIS))
  };
});

// Always replaced as a whole, so that a selection clamped back to the window it came from still
// redraws the slider.
const visibleWindow = shallowRef<VisibleWindow>({ start: 0, end: 0 });

/**
 * The window the chart opens on: one a link named, or else the configured span from the start, so the
 * navigator marks the part of the recording the flamegraph beside it is drawn from.
 */
const resetToInitialWindow = (): void => {
  visibleWindow.value = initialVisibleWindow(
    bounds.value,
    timeConverter.value.getVisibleRangeFromMinutes(props.visibleMinutes || DEFAULT_VISIBLE_MINUTES),
    props.graphUpdater?.linkedTimeRange() ?? null,
    timeConverter.value
  );
};

const showEntireRange = (): void => {
  clearPendingSelection();
  visibleWindow.value = { start: bounds.value.min, end: bounds.value.max };
};

let selectionTimer: ReturnType<typeof setTimeout> | null = null;

function clearPendingSelection(): void {
  if (selectionTimer !== null) {
    clearTimeout(selectionTimer);
    selectionTimer = null;
  }
}

const reportSelection = (isZoomed: boolean): void => {
  const { start, end } = visibleWindow.value;
  emit('update:timeRange', { start, end, isZoomed });
};

// The slider was dragged: the chart follows at once, the flamegraph and the parent after a pause.
const onZoom = (event: object): void => {
  const { start, end } = event as { start: number; end: number };
  selectWindow(windowOfPercent(start, end, bounds.value));
};

const selectWindow = (selected: VisibleWindow): void => {
  const maxSpan = props.fixedWindowMinutes
    ? timeConverter.value.getVisibleRangeFromMinutes(props.fixedWindowMinutes)
    : undefined;
  visibleWindow.value = clampWindow(selected, bounds.value, maxSpan);

  clearPendingSelection();
  if (props.zoomEnabled) {
    selectionTimer = setTimeout(applySelection, SELECTION_DEBOUNCE_MILLIS);
  }
};

const chartView = ref<InstanceType<typeof ChartView> | null>(null);

// Zooms around the time under the pointer. ECharts has this too, but it takes every scroll over the
// chart, with Shift or without, and the page would no longer scroll there.
const onWheel = (event: WheelEvent): void => {
  const area = (event.currentTarget as HTMLElement).getBoundingClientRect();
  if (!event.shiftKey || event.clientY - area.top > MAIN_CHART_BOTTOM) {
    return;
  }
  event.preventDefault();
  const time = chartView.value?.xValueAt(event.clientX - area.left);
  // Browsers turn a scroll with Shift into a horizontal one.
  const scrolled = event.deltaY || event.deltaX;
  if (time === undefined || scrolled === 0) {
    return;
  }
  const pixels =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE ? scrolled * PIXELS_PER_WHEEL_LINE : scrolled;
  const step = Math.min(Math.max(pixels, -MAX_WHEEL_STEP), MAX_WHEEL_STEP);
  const converter = timeConverter.value;
  const { start, end } = visibleWindow.value;
  selectWindow(
    zoomWindow(
      visibleWindow.value,
      Math.min(Math.max(converter.fromChartTime(time), start), end),
      Math.exp(step * WHEEL_SENSITIVITY),
      bounds.value,
      converter.fromChartTime(SHORTEST_WHEEL_SPAN_MILLIS)
    )
  );
};

const applySelection = (): void => {
  selectionTimer = null;
  const { start, end } = visibleWindow.value;
  const span = bounds.value.max - bounds.value.min;
  const isZoomed = end - start < span * WHOLE_RANGE_SHARE;

  if (isZoomed) {
    // The backend takes milliseconds from the start of the recording, hence absoluteTime=false.
    const startMillis = Math.floor(timeConverter.value.toChartTime(start));
    const endMillis = Math.ceil(timeConverter.value.toChartTime(end));
    props.graphUpdater?.updateWithZoom(new TimeRange(startMillis, endMillis, false));
  } else {
    props.graphUpdater?.resetZoom();
  }
  reportSelection(isZoomed);
};

// The "Select entire range" button resets the navigator and the flamegraph with it.
const onSelectEntireRange = (): void => {
  showEntireRange();
  props.graphUpdater?.resetZoom();
  if (props.zoomEnabled) {
    reportSelection(false);
  }
};

// ---- Event markers ----------------------------------------------------------------

const annoTip = ref<HTMLDivElement | null>(null);
const hoveredMarker = shallowRef<ChartAnnotation | null>(null);

const markers = computed(() =>
  (props.xAnnotations ?? []).map(annotation => ({
    ...annotation,
    color: annotation.color || annotationColor
  }))
);

/** What ECharts reports of a pointer event on an element of the chart; only the fields read here. */
interface MarkerPointer {
  componentType: string;
  value?: unknown;
  event?: { event?: MouseEvent };
}

const moveMarkerTooltip = (pointer: MouseEvent): void => {
  const tip = annoTip.value;
  if (!tip) {
    return;
  }
  const { width, height } = tip.getBoundingClientRect();
  let x = pointer.clientX + MARKER_TOOLTIP_OFFSET;
  let y = pointer.clientY + MARKER_TOOLTIP_OFFSET;
  if (x + width > window.innerWidth) {
    x = pointer.clientX - width - MARKER_TOOLTIP_OFFSET;
  }
  if (y + height > window.innerHeight) {
    y = pointer.clientY - height - MARKER_TOOLTIP_OFFSET;
  }
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
};

const onMarkerOver = async (params: unknown): Promise<void> => {
  const { componentType, value, event } = params as MarkerPointer;
  if (componentType !== 'markLine') {
    return;
  }
  const marker = markers.value.find(each => timeConverter.value.toChartTime(each.x) === value);
  hoveredMarker.value = marker?.tooltipHtml ? marker : null;
  await nextTick();
  if (event?.event) {
    moveMarkerTooltip(event.event);
  }
};

const onMarkerMove = (params: unknown): void => {
  const pointer = (params as MarkerPointer).event?.event;
  if (hoveredMarker.value && pointer) {
    moveMarkerTooltip(pointer);
  }
};

const onMarkerOut = (): void => {
  hoveredMarker.value = null;
};

// ---- The chart ----------------------------------------------------------------------

const option = computed(() =>
  timeseriesOption({
    lines: lines.value,
    axes: axes.value,
    bounds: bounds.value,
    window: visibleWindow.value,
    time: timeConverter.value,
    kind: kind.value,
    stacked: props.stacked || false,
    markers: markers.value,
    referenceLines: props.referenceLines,
    selectionColor: primaryColor,
    tooltipSuppressed: () => hoveredMarker.value !== null
  })
);

// New data opens on its own initial window; a search only adds a line and keeps the window. The data
// arrays are replaced when updated, so watching the references is enough.
watch([effectivePrimaryData, () => props.seriesData], resetToInitialWindow, { immediate: true });

// Initialize on mount
onMounted(() => {
  // If graphUpdater is provided, register callbacks for automatic data management
  if (props.graphUpdater) {
    // Set initial visible minutes so flamegraph loads with the correct initial zoom
    if (props.visibleMinutes) {
      props.graphUpdater.setInitialVisibleMinutes(props.visibleMinutes);
    }
    // A recording no longer than that window opens on all of it, without waiting for the timeseries
    props.graphUpdater.setRecordingDuration(
      profileStore.recordingWindow.value?.durationMillis ?? null
    );

    props.graphUpdater.registerTimeseriesCallbacks({
      onUpdateStarted: () => (isLoading.value = true),
      onUpdateFinished: () => (isLoading.value = false),
      onInit: (data: TimeseriesData) => {
        internalPrimaryData.value = extractPrimaryTimeseriesData(data);
        internalSecondaryData.value = extractSecondaryTimeseriesData(data);
        internalTertiaryData.value = extractTertiaryTimeseriesData(data);
        internalSearchData.value = undefined;
      },
      onSearch: (data: TimeseriesData) => {
        internalSearchData.value = extractSecondaryTimeseriesData(data);
      },
      onResetSearch: () => {
        internalSearchData.value = undefined;
      },
      onZoom: () => {},
      onResetZoom: showEntireRange
    });

    // Register control callbacks for SearchBarComponent
    props.graphUpdater.registerTimeseriesControlCallbacks(showEntireRange);
  }
});

onUnmounted(clearPendingSelection);

// Expose methods for parent component access
defineExpose({
  resetBrush: showEntireRange
});
</script>

<style scoped>
.time-series-chart {
  width: 100%;
  min-height: 460px;
  position: relative;
  padding: 0 10px;
  box-sizing: border-box;
}

.chart-content {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.chart-canvas {
  position: relative;
  width: 100%;
}

.time-labels {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--color-text-muted);
  margin-top: 4px;
  width: 100%;
}

.time-label-start {
  text-align: left;
  flex: 1;
}

.time-label-center {
  text-align: center;
  font-size: 12px;
  flex: 2;
}

.zoom-hint {
  margin-left: 8px;
  font-size: 11px;
  color: var(--color-text-light);
}

.time-label-end {
  text-align: right;
  flex: 1;
}

.graph-title {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 5px;
  margin-bottom: 10px;
  gap: 16px;
}

.graph-title-item {
  display: flex;
  align-items: center;
}

.graph-title-icon {
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-right: 6px;
  border-radius: 2px;
}

.graph-title-text {
  font-size: 11px;
  color: var(--color-text);
  font-weight: 500;
}

.reset-zoom-btn {
  background: var(--color-light);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-muted);
  cursor: pointer;
  font-size: 14px;
  padding: 2px 6px;
  transition: all 0.2s ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
}

.reset-zoom-btn:hover {
  background: var(--color-border);
  border-color: var(--color-text-light);
  color: var(--color-text);
}

.reset-zoom-btn:active {
  background: var(--color-border);
  transform: translateY(1px);
}

.reset-zoom-btn-corner {
  position: absolute;
  bottom: 62px;
  right: 24px;
  z-index: 10;
}

@media (max-width: 768px) {
  .time-series-chart {
    padding: 0 5px;
  }
}

/* Custom annotation hover tooltip */
.tsc-anno-tip {
  position: fixed;
  z-index: 9999;
  pointer-events: none;
  max-width: 280px;
  padding: 8px 12px;
  background: var(--color-white);
  border: 1px solid var(--color-border);
  border-left: 3px solid var(--color-danger);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  font-size: 0.82rem;
  line-height: 1.45;
  color: var(--color-text);
}

.tsc-anno-tip :deep(strong) {
  font-weight: 700;
}

.tsc-anno-tip :deep(.tsc-anno-tip-title) {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: var(--color-danger);
  margin-bottom: 3px;
}

.tsc-anno-tip :deep(.tsc-anno-tip-time) {
  color: var(--color-text-muted);
  font-size: 0.76rem;
  margin-top: 3px;
}
</style>
