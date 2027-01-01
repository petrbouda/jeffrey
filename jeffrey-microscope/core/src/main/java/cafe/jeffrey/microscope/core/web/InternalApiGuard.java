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

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.URI;
import java.util.Collection;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Keeps websites the user merely visits away from the UI's REST API, which authenticates nobody.
 * A browser offers them two ways in:
 * <ul>
 *     <li><b>DNS rebinding</b>: a site points its own name at the user's machine, after which its page
 *     and Microscope share an origin. The request still carries the site's name as its {@code Host}, so
 *     a full DNS name is served only when it is configured. An address, {@code localhost} and a name
 *     without a dot cannot be a public site's.</li>
 *     <li><b>A cross-site request</b>: a page posts to {@code localhost} without being able to read the
 *     answer. The browser says so itself in {@code Sec-Fetch-Site}; where it does not, which is plain
 *     HTTP to anything but this machine, {@code Origin} must name the host the request went to. Reads
 *     pass, since the browser keeps their answer from the page.</li>
 * </ul>
 * A client that is no browser sends neither header and is not affected.
 */
public final class InternalApiGuard {

    private static final Logger LOG = LoggerFactory.getLogger(InternalApiGuard.class);

    /** The property listing the names Microscope is opened under, named in the refusal. */
    public static final String ALLOWED_HOSTS_PROPERTY = "jeffrey.microscope.allowed-hosts";

    private static final String HOST_HEADER = "Host";
    private static final String FORWARDED_HOST_HEADER = "X-Forwarded-Host";
    private static final String ORIGIN_HEADER = "Origin";
    private static final String FETCH_SITE_HEADER = "Sec-Fetch-Site";
    private static final Set<String> OWN_FETCH_SITES = Set.of("same-origin", "none");
    private static final Set<String> READING_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    private static final String LOCALHOST = "localhost";
    private static final Pattern IPV4 = Pattern.compile("\\d{1,3}(\\.\\d{1,3}){3}");
    private static final String IPV6_SEPARATOR = ":";
    private static final String LABEL_SEPARATOR = ".";

    private static final String UNKNOWN_HOST =
            "This Microscope is not configured to be opened as '%s'. Add the name to " + ALLOWED_HOSTS_PROPERTY
                    + " and restart it, or open it by localhost or its IP address.";
    private static final String CROSS_SITE =
            "A change requested by another website is not accepted. If this is Microscope's own page behind a "
                    + "reverse proxy, add the name it is opened under to " + ALLOWED_HOSTS_PROPERTY + ".";

    private final Set<String> configuredNames;

    /** @param configuredNames the DNS names Microscope is opened under */
    public InternalApiGuard(Collection<String> configuredNames) {
        this.configuredNames = configuredNames.stream()
                .filter(Objects::nonNull)
                .map(InternalApiGuard::normalized)
                .filter(name -> !name.isEmpty())
                .filter(name -> !isNoPublicName(name))
                .collect(Collectors.toUnmodifiableSet());
    }

    /** Why the request must be refused; empty when it may be served. */
    public Optional<String> refusal(HttpServletRequest request) {
        String host = normalized(request.getServerName());
        if (!isNoPublicName(host) && !configuredNames.contains(host)) {
            LOG.warn("Refused an API request to an unknown host: host={} property={}", host, ALLOWED_HOSTS_PROPERTY);
            return Optional.of(UNKNOWN_HOST.formatted(host));
        }
        if (!READING_METHODS.contains(request.getMethod()) && isCrossSite(request)) {
            LOG.warn("Refused an API change from another website: method={} origin={}",
                    request.getMethod(), request.getHeader(ORIGIN_HEADER));
            return Optional.of(CROSS_SITE);
        }
        return Optional.empty();
    }

    private boolean isCrossSite(HttpServletRequest request) {
        String fetchSite = request.getHeader(FETCH_SITE_HEADER);
        if (fetchSite != null) {
            return !OWN_FETCH_SITES.contains(fetchSite);
        }
        String origin = request.getHeader(ORIGIN_HEADER);
        return origin != null && !isOwnOrigin(origin, request);
    }

    /**
     * Compared as the browser wrote them, port included, so TLS ended by a proxy makes no difference.
     * The forwarded host is trusted here alone: a page cannot add that header to a cross-site request
     * without a preflight, which nothing answers.
     */
    private boolean isOwnOrigin(String origin, HttpServletRequest request) {
        URI uri;
        try {
            uri = URI.create(origin);
        } catch (IllegalArgumentException e) {
            return false;
        }
        String authority = uri.getRawAuthority();
        if (authority == null || uri.getHost() == null) {
            return false;
        }
        return authority.equalsIgnoreCase(request.getHeader(HOST_HEADER))
                || authority.equalsIgnoreCase(request.getHeader(FORWARDED_HOST_HEADER))
                || configuredNames.contains(normalized(uri.getHost()));
    }

    /** An address, this machine, or a name only a local resolver answers. */
    private static boolean isNoPublicName(String host) {
        return host.equals(LOCALHOST)
                || host.contains(IPV6_SEPARATOR)
                || IPV4.matcher(host).matches()
                || !host.contains(LABEL_SEPARATOR);
    }

    private static String normalized(String host) {
        return host == null ? "" : host.strip().toLowerCase(Locale.ROOT);
    }
}
