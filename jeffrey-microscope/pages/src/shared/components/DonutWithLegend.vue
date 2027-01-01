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
  <div :class="{ 'layout-side': legendPosition === 'right' }">
    <div
      v-if="slices.length > 0"
      class="donut"
      :style="legendPosition === 'right' ? { width: `${chartHeight}px` } : undefined"
    >
      <ChartView
        :option="option"
        :height="chartHeight"
        @mouseover="hoveredIndex = $event.dataIndex"
        @mouseout="hoveredIndex = null"
      />
      <div class="donut-center">
        <span class="donut-center-label">{{ center.label }}</span>
        <span class="donut-center-value">{{ center.value }}</span>
      </div>
    </div>
    <table v-if="data.legendItems.length > 0" class="legend-table">
      <tbody>
        <tr v-for="(item, index) in data.legendItems" :key="index">
          <td><span class="legend-dot" :style="{ backgroundColor: item.color }"></span></td>
          <td>{{ item.label }}</td>
          <td>{{ item.value }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import ChartView from '@shared/components/ChartView.vue';
import { donutOption } from '@shared/charts/donutOption';

export interface DonutLegendItem {
  color: string;
  label: string;
  value: string;
}

export interface DonutChartData {
  series: number[];
  labels: string[];
  colors: string[];
  legendItems: DonutLegendItem[];
  totalLabel?: string;
  totalValue: string;
}

const props = withDefaults(
  defineProps<{
    data: DonutChartData;
    tooltipFormatter?: (val: number) => string;
    chartHeight?: number;
    legendPosition?: 'bottom' | 'right';
  }>(),
  {
    tooltipFormatter: (val: number) => val + ' items',
    chartHeight: 300,
    legendPosition: 'bottom'
  }
);

const slices = computed(() =>
  props.data.series.map((value, index) => ({
    label: props.data.labels[index],
    value,
    color: props.data.colors[index]
  }))
);

const option = computed(() => donutOption(slices.value, props.tooltipFormatter));

// The hole shows the slice under the pointer, and the total otherwise.
const hoveredIndex = ref<number | null>(null);

const center = computed(() => {
  const slice = hoveredIndex.value === null ? undefined : slices.value[hoveredIndex.value];
  if (slice) {
    return { label: slice.label, value: props.tooltipFormatter(slice.value) };
  }
  return { label: props.data.totalLabel || 'Total', value: props.data.totalValue };
});
</script>

<style scoped>
.donut {
  position: relative;
}

.layout-side .donut {
  flex: none;
}

.donut-center {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 7.5rem;
  height: fit-content;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  pointer-events: none;
}

.donut-center-label {
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.donut-center-value {
  font-size: 1.1rem;
  color: var(--color-dark);
}

.layout-side {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.layout-side .legend-table {
  margin-top: 0;
}

.legend-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 0.5rem;
}

.legend-table td {
  padding: 0.3rem 0.5rem;
  border: none;
  font-size: 0.8rem;
  color: var(--color-text);
}

.legend-table td:first-child {
  width: 20px;
  padding-right: 0;
}

.legend-table td:last-child {
  text-align: right;
  font-family: 'Courier New', monospace;
  font-weight: 600;
  color: var(--color-dark);
}

.legend-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
</style>
