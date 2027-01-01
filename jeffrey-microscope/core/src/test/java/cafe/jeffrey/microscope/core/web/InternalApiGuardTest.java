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

package cafe.jeffrey.microscope.core.web;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class InternalApiGuardTest {

    private static final String PUBLIC_NAME = "microscope.example.com";

    private final InternalApiGuard guard = new InternalApiGuard(List.of(PUBLIC_NAME, "localhost", ""));

    private static MockHttpServletRequest request(String method, String host) {
        MockHttpServletRequest request = new MockHttpServletRequest(method, "/api/internal/recordings/recordings");
        // As a servlet container reads it: the name without its port, an IPv6 address in its brackets
        request.setServerName(host.startsWith("[") ? host.substring(0, host.indexOf(']') + 1) : host.split(":")[0]);
        request.addHeader("Host", host);
        return request;
    }

    private void assertServed(MockHttpServletRequest request) {
        assertTrue(guard.refusal(request).isEmpty(), () -> guard.refusal(request).toString());
    }

    private void assertRefused(MockHttpServletRequest request) {
        assertTrue(guard.refusal(request).orElse("").contains(InternalApiGuard.ALLOWED_HOSTS_PROPERTY));
    }

    @Nested
    class TheHostItWentTo {

        @ParameterizedTest
        @ValueSource(strings = {
                "localhost:8585", "127.0.0.1:8585", "192.168.1.20:8585", "[::1]:8585", "microscope:8585",
                PUBLIC_NAME, "MICROSCOPE.example.com"})
        void isServedWhenNoWebsiteCouldOwnIt(String host) {
            assertServed(request("GET", host));
        }

        /** Rebinding: the page's own name, now resolving to this machine, and its own origin. */
        @ParameterizedTest
        @ValueSource(strings = {"evil.example:8585", "127.0.0.1.evil.example", "localhost.", "sub." + PUBLIC_NAME})
        void isRefusedWhenItIsAnUnknownName(String host) {
            MockHttpServletRequest rebound = request("GET", host);
            rebound.addHeader("Sec-Fetch-Site", "same-origin");

            assertRefused(rebound);
        }
    }

    @Nested
    class AChange {

        @Test
        void fromAClientThatIsNoBrowserIsServed() {
            assertServed(request("POST", "localhost:8585"));
        }

        @ParameterizedTest
        @ValueSource(strings = {"cross-site", "same-site"})
        void isRefusedWhenTheBrowserSaysAnotherSiteSentIt(String site) {
            MockHttpServletRequest request = request("DELETE", "localhost:8585");
            request.addHeader("Sec-Fetch-Site", site);

            assertRefused(request);
        }

        /** The browser's word settles it, so a proxy that rewrites Host changes nothing. */
        @Test
        void fromItsOwnPageIsServedBehindAProxyThatRewritesTheHost() {
            MockHttpServletRequest request = request("POST", "upstream:8585");
            request.addHeader("Sec-Fetch-Site", "same-origin");
            request.addHeader("Origin", "https://jeffrey.internal.example");

            assertServed(request);
        }

        @ParameterizedTest
        @ValueSource(strings = {
                "http://evil.example", "http://192.168.1.20:3000", "https://192.168.1.20", "null", "not a uri"})
        void isRefusedFromAForeignOrigin(String origin) {
            MockHttpServletRequest request = request("POST", "192.168.1.20:8585");
            request.addHeader("Origin", origin);

            assertRefused(request);
        }

        @Test
        void isServedFromTheOriginItWentTo() {
            MockHttpServletRequest request = request("POST", "192.168.1.20:8585");
            request.addHeader("Origin", "http://192.168.1.20:8585");

            assertServed(request);
        }

        @Test
        void isServedFromTheNameAProxyForwarded() {
            MockHttpServletRequest request = request("POST", "upstream:8585");
            request.addHeader("Origin", "http://jeffrey.lan.example");
            request.addHeader("X-Forwarded-Host", "jeffrey.lan.example");

            assertServed(request);
        }

        @Test
        void isServedFromAConfiguredNameTheProxyDoesNotForward() {
            MockHttpServletRequest request = request("POST", "upstream:8585");
            request.addHeader("Origin", "http://" + PUBLIC_NAME);

            assertServed(request);
        }

        /** The MCP list holds localhost by default, which must not open every port of this machine. */
        @Test
        void isRefusedFromAnotherPortOfThisMachine() {
            MockHttpServletRequest request = request("POST", "localhost:8585");
            request.addHeader("Origin", "http://localhost:3000");

            assertRefused(request);
        }
    }

    @Test
    void aReadFromAnotherSiteIsServedSinceItsAnswerNeverReachesThePage() {
        MockHttpServletRequest request = request("GET", "localhost:8585");
        request.addHeader("Sec-Fetch-Site", "cross-site");

        assertFalse(guard.refusal(request).isPresent());
    }
}
