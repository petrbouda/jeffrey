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

package cafe.jeffrey.microscope.core;

import cafe.jeffrey.microscope.core.utils.Json;
import cafe.jeffrey.shared.volume.VolumeWriter;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static cafe.jeffrey.microscope.core.test.recording.RecordedSession.CHUNKS;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Deleting a recording, asked for from where it must not simply happen: an agent whose user confirmed
 * another recording, and a website in the user's browser.
 */
class DeleteConfirmationIntegrationTest extends LocalVolumeMicroscope {

    private static final String DELETE = "recordings_delete";
    private static final ObjectNode CONFIRMED = (ObjectNode) Json.readTree(
            "{\"confirmDeletion\":{\"action\":\"accept\",\"content\":{\"confirm\":true}}}");

    /** A recording of this test's own: the other classes share this Microscope and what they downloaded. */
    private String recording(String name) {
        Path imports = RUN.resolve("imports");
        try {
            Files.createDirectories(imports);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        Path file = VolumeWriter.file(imports, name, CHUNKS.getFirst().bytes());
        byte[] imported = microscope.postForBytes(
                "/api/internal/recordings/from-path", Json.createObject().put("path", file.toString()));
        return Json.readTree(new String(imported, StandardCharsets.UTF_8)).path("recordingId").asString();
    }

    private static ObjectNode naming(String recordingId) {
        return Json.createObject().put("recordingId", recordingId);
    }

    private boolean isStored(String recordingId) {
        for (JsonNode stored : microscope.get("/api/internal/recordings/recordings")) {
            if (stored.path("id").asString().equals(recordingId)) {
                return true;
            }
        }
        return false;
    }

    @Test
    void aConfirmationDeletesOnlyTheRecordingItWasGivenFor() {
        String confirmed = recording("confirmed.jfr");
        String other = recording("other.jfr");
        JsonNode asked = microscope.answering(DELETE, naming(confirmed), null, null);
        assertEquals("input_required", asked.path("resultType").asString(), asked::toString);

        JsonNode redirected = microscope.answering(DELETE, naming(other), asked, CONFIRMED);

        assertEquals("input_required", redirected.path("resultType").asString(), redirected::toString);
        assertTrue(redirected.toString().contains(other), "the user is asked about the other recording");
        assertTrue(isStored(other));

        JsonNode deleted = microscope.answering(DELETE, naming(confirmed), asked, CONFIRMED);

        assertEquals("DELETED", deleted.path("structuredContent").path("status").asString(), deleted::toString);
        assertTrue(!isStored(confirmed) && isStored(other));
    }

    @Test
    void anotherWebsiteDeletesNothingThroughTheUiApi() {
        String recordingId = recording("cross-site.jfr");

        HttpResponse<String> response =
                microscope.deleteFromAnotherSite("/api/internal/recordings/recordings/" + recordingId);

        assertEquals(403, response.statusCode(), response::body);
        assertTrue(isStored(recordingId));
    }
}
