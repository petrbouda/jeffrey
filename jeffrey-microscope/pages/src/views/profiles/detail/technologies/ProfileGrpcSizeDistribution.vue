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
  <div>
    <CustomDisabledFeatureAlert
      v-if="isGrpcDashboardDisabled"
      :title="mode === 'client' ? 'gRPC Client Dashboard' : 'gRPC Server Dashboard'"
      event-type="gRPC exchange"
    />

    <div v-else>
      <LoadingState v-if="isLoading" />

      <ErrorState v-else-if="error" :message="error" />

      <div v-if="trafficData && trafficData.sizeBuckets?.length" class="dashboard-container">
        <GrpcTrafficStats :header="trafficData.header" />
        <ChartSection title="Message Size Distribution" icon="bar-chart" :full-width="true">
          <ChartView :option="histogramOption" :height="HISTOGRAM_HEIGHT" />
        </ChartSection>
      </div>

      <div v-else-if="!isLoading && !error" class="p-4 text-center">
        <h3 class="text-muted">No Size Distribution Data Available</h3>
        <p class="text-muted">No gRPC size distribution data found for this profile</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import ProfileGrpcClient from '@/services/api/ProfileGrpcClient';
import type { GrpcTrafficData } from '@/services/api/ProfileGrpcClient';
import GrpcTrafficStats from '@/components/grpc/GrpcTrafficStats.vue';
import ChartSection from '@/components/ChartSection.vue';
import ChartView from '@shared/components/ChartView.vue';
import { columnOption } from '@shared/charts/barOptions';
import ChartColors from '@shared/services/ChartColors';
import LoadingState from '@shared/components/LoadingState.vue';
import ErrorState from '@shared/components/ErrorState.vue';
import CustomDisabledFeatureAlert from '@/components/alerts/CustomDisabledFeatureAlert.vue';
import FeatureType from '@/services/api/model/FeatureType';
import { useTechnologyData } from '@/composables/useTechnologyData';

interface Props {
  disabledFeatures?: FeatureType[];
}

const props = withDefaults(defineProps<Props>(), {
  disabledFeatures: () => []
});

const HISTOGRAM_HEIGHT = 350;

const route = useRoute();

const mode = (route.query.mode as 'client' | 'server') || 'server';

const isGrpcDashboardDisabled = computed(() => {
  const featureType =
    mode === 'client' ? FeatureType.GRPC_CLIENT_DASHBOARD : FeatureType.GRPC_SERVER_DASHBOARD;
  return props.disabledFeatures.includes(featureType);
});

const client = new ProfileGrpcClient(mode, route.params.profileId as string);

const {
  data: trafficData,
  isLoading,
  error
} = useTechnologyData<GrpcTrafficData>(() => client.getTraffic(), isGrpcDashboardDisabled);

const histogramOption = computed(() =>
  columnOption({
    bars: (trafficData.value?.sizeBuckets ?? []).map(bucket => ({
      label: bucket.label,
      value: bucket.count
    })),
    seriesName: 'Call Count',
    color: ChartColors.chartColor('color-primary'),
    categoryTitle: 'Message Size',
    valueTitle: 'Call Count',
    format: value => `${value} calls`
  })
);
</script>
