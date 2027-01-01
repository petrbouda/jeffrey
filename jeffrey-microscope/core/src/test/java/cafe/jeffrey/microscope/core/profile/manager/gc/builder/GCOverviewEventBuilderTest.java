/*
 * Jeffrey
 * Copyright (C) 2025 Petr Bouda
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

package cafe.jeffrey.microscope.core.profile.manager.gc.builder;

import cafe.jeffrey.microscope.core.profile.manager.model.gc.GCOverviewData;
import cafe.jeffrey.microscope.core.profile.manager.model.gc.GCPauseBucket;
import cafe.jeffrey.microscope.core.profile.model.Type;
import cafe.jeffrey.microscope.core.profile.model.time.RelativeTimeRange;
import cafe.jeffrey.microscope.core.profile.persistence.api.GenericRecord;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DisplayName("GCOverviewEventBuilder")
class GCOverviewEventBuilderTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Instant START = Instant.parse("2026-01-01T10:00:00Z");
    private static final int LONGEST_PAUSES = 10;
    private static final double HISTOGRAM_PRECISION = 0.01;

    private static GCOverviewData overviewOf(Duration... pauses) {
        RelativeTimeRange range = new RelativeTimeRange(Duration.ZERO, Duration.ofMinutes(1));
        GCOverviewEventBuilder builder = new G1GCOverviewEventBuilder(range, LONGEST_PAUSES);
        for (int gcId = 0; gcId < pauses.length; gcId++) {
            builder.onRecord(collection(gcId, pauses[gcId]));
        }
        return builder.build();
    }

    private static GenericRecord collection(int gcId, Duration pause) {
        ObjectNode fields = MAPPER.createObjectNode();
        fields.put("gcId", gcId);
        fields.put("name", "G1New");
        fields.put("cause", "G1 Evacuation Pause");
        fields.put("sumOfPauses", pause.toNanos());
        fields.put("longestPause", pause.toNanos());
        Duration offset = Duration.ofSeconds(gcId);
        return new GenericRecord(
                Type.GARBAGE_COLLECTION, "Garbage Collection", START.plus(offset), offset, pause,
                null, null, 1, 0, fields);
    }

    @Nested
    @DisplayName("Pause distribution")
    class PauseDistribution {

        @Test
        @DisplayName("A pause just over a bound belongs to the range that starts there")
        void pauseOverBound() {
            List<Long> counts = overviewOf(Duration.ofMillis(5), Duration.ofNanos(5_400_000))
                    .pauseDistribution().buckets().stream()
                    .limit(3)
                    .map(GCPauseBucket::count)
                    .toList();

            assertEquals(List.of(0L, 1L, 1L), counts);
        }
    }

    @Nested
    @DisplayName("Percentiles")
    class Percentiles {

        @Test
        @DisplayName("The median is the pause in the middle, not the average")
        void median() {
            long median = overviewOf(Duration.ofMillis(2), Duration.ofMillis(4), Duration.ofMillis(900))
                    .header().p50PauseTime();

            long expected = Duration.ofMillis(4).toNanos();
            assertEquals(expected, median, expected * HISTOGRAM_PRECISION);
        }
    }
}
