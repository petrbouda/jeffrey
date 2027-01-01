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

package cafe.jeffrey.microscope.core.manager;

import cafe.jeffrey.microscope.core.utils.Json;
import cafe.jeffrey.microscope.core.web.dto.response.UpdateCheckResult;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GitHubReleaseCheckerTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-06-01T12:00:00Z"), ZoneOffset.UTC);

    /** What release.yml attaches to a Microscope release, among GitHub's own fields. */
    private static final String RELEASE = """
            {"tag_name": "v0.16.0", "html_url": "https://github.com/release", "assets": [
              {"name": "checksums.txt", "browser_download_url": "https://github.com/checksums.txt"},
              {"name": "microscope.jar", "browser_download_url": "https://github.com/microscope.jar"}]}
            """;

    @Test
    void linksTheJarANewerReleaseShips() throws Exception {
        HttpResponse<String> response = mock();
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(RELEASE);
        HttpClient http = mock(HttpClient.class);
        when(http.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()))
                .thenReturn(response);

        UpdateCheckResult result =
                new GitHubReleaseChecker(Json.mapper(), CLOCK, true, http).check("0.15.0").orElseThrow();

        assertTrue(result.updateAvailable());
        assertEquals("https://github.com/microscope.jar", result.downloadUrl());
    }
}
