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
  <div ref="container" :style="{ height: `${height}px` }">
    <VChart
      v-if="hasWidth"
      v-bind="$attrs"
      ref="chart"
      :option="option"
      :theme="THEME"
      :init-options="initOptions"
      :update-options="UPDATE_OPTIONS"
      autoresize
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import VChart from 'vue-echarts';
import type { ChartOption } from '@shared/charts/echarts';
import '@shared/charts/echarts';
import { baseTheme } from '@shared/charts/chartTheme';

/**
 * Every ECharts chart is drawn through this component: resized with its container, and always
 * drawn from the whole option - what a chart remembers (a zoom, a selection) is the caller's state
 * and part of the option. ECharts' events pass through to the caller's listeners.
 *
 * ECharts measures its container when it starts, so a chart in a hidden tab waits until the tab is
 * opened.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
  option: ChartOption;
  /** In pixels; the width is the container's. */
  height: number;
  /** SVG unless the chart has so many elements that a page would carry them all. */
  renderer?: 'svg' | 'canvas';
}>();

const THEME = baseTheme();
const initOptions = { renderer: props.renderer ?? 'svg' } as const;
const UPDATE_OPTIONS = { notMerge: true };

const container = ref<HTMLDivElement | null>(null);
const chart = ref<InstanceType<typeof VChart> | null>(null);
const hasWidth = ref(false);

const observer = new ResizeObserver(([entry]) => {
  if (entry.contentRect.width > 0) {
    hasWidth.value = true;
    observer.disconnect();
  }
});

onMounted(() => {
  if (container.value) {
    observer.observe(container.value);
  }
});
onUnmounted(() => observer.disconnect());

type Action = Parameters<InstanceType<typeof VChart>['dispatchAction']>[0];

defineExpose({
  dispatchAction: (action: Action) => chart.value?.dispatchAction(action),
  /** The value of the first x axis at a pixel from the left of the chart. */
  xValueAt: (pixel: number): number | undefined =>
    chart.value?.convertFromPixel({ xAxisIndex: 0 }, pixel) as number | undefined
});
</script>
