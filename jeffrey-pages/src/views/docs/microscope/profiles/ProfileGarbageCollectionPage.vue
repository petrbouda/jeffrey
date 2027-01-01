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

<script setup lang="ts">
import { onMounted } from 'vue';
import DocsCallout from '@/components/docs/DocsCallout.vue';
import DocsNavFooter from '@/components/docs/DocsNavFooter.vue';
import DocsPageHeader from '@/components/docs/DocsPageHeader.vue';
import { useDocHeadings } from '@/composables/useDocHeadings';

const { setHeadings } = useDocHeadings();

const headings = [
  { id: 'overview', text: 'Overview', level: 2 },
  { id: 'pause-distribution', text: 'Pause Distribution', level: 2 },
  { id: 'gc-efficiency', text: 'GC Efficiency', level: 2 },
  { id: 'longest-pauses', text: 'Longest Pauses', level: 2 },
  { id: 'concurrent-cycles', text: 'Concurrent Cycles', level: 2 },
  { id: 'tenuring', text: 'Promotion & Tenuring', level: 2 },
  { id: 'ihop', text: 'G1 IHOP & CPU', level: 2 },
  { id: 'reference-processing', text: 'Reference Processing', level: 2 },
  { id: 'sub-phases', text: 'Sub-Phases', level: 2 },
  { id: 'plab', text: 'G1 PLAB Statistics', level: 2 },
  { id: 'timeseries', text: 'Timeseries', level: 2 },
  { id: 'configuration', text: 'GC Configuration', level: 2 },
  { id: 'pause-types', text: 'Pause Types Reference', level: 2 }
];

onMounted(() => {
  setHeadings(headings);
});
</script>

<template>
  <article class="docs-article">
    <DocsPageHeader
      title="Garbage Collection"
      icon="bi bi-recycle"
    />

    <div class="docs-content">
      <p>The Garbage Collection page summarises every GC event JFR captured during the recording — pause durations, throughput, collector activity, and the reasons each collection was triggered. The view is split across seven analysis tabs that build from a high-level overview down to per-event detail, plus a <em>How It Works</em> explainer.</p>

      <h2 id="overview">Overview</h2>
      <p>A header strip at the top of the page surfaces the headline numbers — total collections, young vs. old splits, pause-time percentiles (max, p99, p95), throughput percentage, and collection frequency — so you can judge GC health at a glance before drilling into any tab.</p>

      <DocsCallout type="tip">
        <strong>Where to start:</strong> open <em>Pause Distribution</em> first to see whether pauses are short and tight or long-tailed, then jump to <em>Longest Pauses</em> to investigate the worst events.
      </DocsCallout>

      <DocsCallout type="info">
        <strong>No GC events in the recording:</strong> the Garbage Collection pages are built from <code>jdk.GCConfiguration</code> and the JDK's collection events. A recording that lacks them — typically async-profiler without <code>jfrsync</code>, which writes only heap summaries — greys out the Garbage Collection entries in the sidebar and shows a <em>Garbage Collection Unavailable</em> notice on every GC page instead, and the <em>GC Pauses</em> tile on the Summary reads <em>Not recorded</em>. Heap usage is still on the Heap Allocations page. Add <code>jfrsync=default</code> to async-profiler, or record with JFR directly, to get them next time.
      </DocsCallout>

      <h2 id="pause-distribution">Pause Distribution</h2>
      <p>A bar chart that buckets every pause by duration (e.g. 0–5&nbsp;ms, 5–10&nbsp;ms, 10–25&nbsp;ms, …). The shape of the histogram tells you whether pauses cluster around a tight value (healthy) or spread across a wide range (problematic tail latencies). Useful for spotting outliers that the headline percentiles smooth over.</p>
      <p>Lines mark the median, the 95th and the 99th percentile. When the recording names a pause target (<code>pauseTarget</code> in <code>jdk.GCConfiguration</code>, from <code>-XX:MaxGCPauseMillis</code>), it is marked too and the ranges past it are drawn in red.</p>

      <h2 id="gc-efficiency">GC Efficiency</h2>
      <p>A donut chart and side panel breaking total wall time into <strong>application time</strong> vs. <strong>GC time</strong>, plus the throughput / overhead percentages and collection frequency. This is the page to point at when you need to demonstrate "we spend N% of the JVM's life in GC" to a stakeholder.</p>

      <h2 id="longest-pauses">Longest Pauses</h2>
      <p>A sortable table of the slowest individual pause events, including the GC ID, cause, collector name, sum-of-pauses, total duration, before / after heap occupancy, the absolute and percent difference, and a memory-reclaim efficiency bar. Click any row to open a detail modal with the per-event metadata.</p>

      <p>Each row's <strong>Cause</strong> badge has a hover tooltip describing what the JVM was responding to. The full taxonomy of causes lives on the <em>Pause Types</em> tab below.</p>

      <h2 id="concurrent-cycles">Concurrent Cycles</h2>
      <p>For collectors that perform concurrent work (G1, ZGC, Shenandoah, CMS), this tab lists the longest concurrent cycle events with their timestamp, collector name, total duration, and sum of stop-the-world sub-pauses. Collectors that don't support concurrent cycles (e.g. Serial, Parallel) display an information notice instead.</p>

      <h2 id="tenuring">Promotion &amp; Tenuring</h2>
      <p>Per-collection survivor-age distributions from <code>jdk.TenuringDistribution</code> — how many bytes survive at each age before promotion to the old generation — shown as a heatmap (one column per collection, one row per survivor age, a stronger color for more bytes) and a detailed per-collection table. Color that climbs to the top rows is data that keeps surviving and is copied at every collection until it is promoted. Drag the handles of the color scale to hide the small cells.</p>

      <h2 id="ihop">G1 IHOP &amp; CPU</h2>
      <p>For the G1 collector: the adaptive IHOP threshold vs. current old-generation occupancy over time (<code>jdk.G1AdaptiveIHOP</code>) — when the occupancy line crosses the threshold, a concurrent marking cycle starts — plus per-collection CPU cost (user/system/real) from <code>jdk.GCCPUTime</code> and pause-target adherence (MMU) from <code>jdk.G1MMU</code>, which flags collections whose GC time exceeded the configured pause target. This tab explains <em>why</em> concurrent cycles begin when they do and whether G1 is hitting its pause goal.</p>

      <h2 id="reference-processing">Reference Processing</h2>
      <p>No longer a Garbage Collection tab: this view lives under <strong>Application &rarr; Memory Issues &rarr; Reference Processing</strong>. The old <code>garbage-collection/reference-processing</code> address still redirects there.</p>
      <p>From <code>jdk.GCReferenceStatistics</code> — the count of Soft, Weak, Final and Phantom references each collection processes. On JDK 26 the event carries only the processed count per type and the GC id (no per-phase time), so the views are count-based: a stacked-by-type <strong>timeline</strong> (Soft-reference bursts track heap-pressure episodes; rising Final/Phantom volume points at finalizer/cleaner load), a <strong>by-type</strong> totals/averages table, and a <strong>per-GC</strong> breakdown ranking the collections that processed the most references.</p>

      <h2 id="sub-phases">Sub-Phases</h2>
      <p>A breakdown of the parallel sub-phases that make up stop-the-world pauses (<code>jdk.GCPhaseParallel</code>) — e.g. Ext Root Scanning, Object Copy, Termination — aggregated by phase name across all GC worker threads and collections, with count, total/average/max time and share of total. Find which sub-phase dominates a pause: heavy Object Copy points at high promotion volume, heavy Termination at worker load imbalance. The event is off in many GC configurations, so this tab may be empty.</p>

      <h2 id="plab">G1 PLAB Statistics</h2>
      <p>For the G1 collector: per-evacuation promotion-buffer (PLAB) statistics from <code>jdk.G1EvacuationYoungStatistics</code> and <code>jdk.G1EvacuationOldStatistics</code>. PLABs are the thread-local buffers G1 uses to copy surviving objects during a collection; each row shows the GC id, generation (young/old), bytes allocated for PLABs, bytes actually used, total wasted bytes (alignment + refill + undo + evacuation-failure waste) and the resulting waste percentage, plus direct allocations, regions refilled and PLABs filled. A high waste percentage means PLABs are poorly sized (tune <code>-XX:+ResizePLAB</code> / the PLAB-size flags); non-zero failure bytes signal to-space exhaustion (evacuation failure), the usual cause of surprise Full GCs. These events are in the JFR <em>Detailed</em> category and off in most recording configs, so the tab is empty unless they were explicitly enabled under G1.</p>

      <h2 id="timeseries">Timeseries</h2>
      <p>A sibling page of the Overview in the Garbage Collection sidebar group. Below the same header metrics, three tabs plot the recording second by second, each with Young, Old and Full GC as separate series: <strong>Count</strong> (collections per second &mdash; periods of high GC activity), <strong>Max Pause</strong> (the longest single pause in each second &mdash; worst-case latency spikes) and <strong>Sum of Pauses</strong> (total pause time per second &mdash; overall GC overhead and its throughput cost).</p>

      <h2 id="configuration">GC Configuration</h2>
      <p>The collector set-up the JVM reported at startup, grouped into sections: <strong>Collector</strong> (detected type, young and old collectors, explicit-GC handling, pause target), <strong>Heap</strong> (min, max and initial size, compressed oops and their mode, object alignment, heap address bits), <strong>Threads</strong> (parallel and concurrent GC threads, dynamic threads), <strong>TLAB</strong>, <strong>Survivor</strong> (initial and max tenuring threshold) and <strong>Young Generation</strong> (min and max new size, new ratio). It reads <code>jdk.GCConfiguration</code>, <code>jdk.GCHeapConfiguration</code>, <code>jdk.GCTLABConfiguration</code>, <code>jdk.GCSurvivorConfiguration</code> and <code>jdk.YoungGenerationConfiguration</code>; a recording without <code>jdk.GCConfiguration</code> (async-profiler without <code>jfrsync</code>, for example) leaves the collector unknown.</p>

      <h2 id="pause-types">Pause Types Reference</h2>
      <p>A searchable, category-filterable reference for every GC cause the JVM may emit. Use the search input to filter by cause name, or click the category chips to narrow to a single group:</p>

      <ul>
        <li><strong>Allocation-Driven Pauses</strong> — Allocation Failure, G1 Evacuation Pause, G1 Humongous Allocation, To-space Exhausted, Promotion Failed.</li>
        <li><strong>Concurrent Cycles</strong> — Concurrent Mark Start, Concurrent Mode Failure.</li>
        <li><strong>Memory Pressure &amp; Failure Modes</strong> — Last Ditch Collection, Metadata GC Threshold, Metadata GC Clear Soft References.</li>
        <li><strong>JVM-Initiated Tuning</strong> — Ergonomics, Proactive, Warmup, Timer.</li>
        <li><strong>External / Diagnostic Triggers</strong> — System.gc(), Diagnostic Command, JFR Periodic, Heap Inspection/Dump, GCLocker Initiated GC.</li>
      </ul>

      <p>The same descriptions back the hover tooltips on the <em>Longest Pauses</em> table — there is one source of truth for cause copy, so the tab and the per-event tooltip can never disagree.</p>

      <DocsCallout type="info">
        <strong>Read the JFR canonical event list:</strong> the
        <a href="https://sap.github.io/jfrevents/" target="_blank" rel="noopener">SAP JFR Events catalog</a>
        documents every GC-related event the JDK emits, including the exact cause strings.
      </DocsCallout>
    </div>

    <DocsNavFooter />
  </article>
</template>

<style scoped>
@import '@/views/docs/docs-page.css';
</style>
