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

package cafe.jeffrey.microscope.core.mcp;

import cafe.jeffrey.microscope.core.utils.Json;
import cafe.jeffrey.microscope.mcp.server.McpCallContext;
import cafe.jeffrey.microscope.mcp.server.McpClientCapabilities;
import cafe.jeffrey.microscope.mcp.server.McpFormElicitation;
import cafe.jeffrey.microscope.mcp.server.McpInputRequest;
import cafe.jeffrey.microscope.mcp.server.McpInputResponse;
import cafe.jeffrey.microscope.mcp.server.McpProgressSink;
import cafe.jeffrey.microscope.mcp.server.McpToolAnnotations;
import cafe.jeffrey.microscope.mcp.server.McpToolOutcome;
import cafe.jeffrey.microscope.mcp.server.McpToolProvider;
import cafe.jeffrey.microscope.mcp.server.McpToolResult;
import cafe.jeffrey.microscope.mcp.server.McpToolSpec;
import cafe.jeffrey.microscope.mcp.server.McpTraceContext;
import cafe.jeffrey.microscope.mcp.server.ToolDispatchException;
import cafe.jeffrey.microscope.mcp.server.ToolExecutionException;
import io.modelcontextprotocol.modern.McpSchema;
import io.modelcontextprotocol.modern.server.McpRequestContext;
import io.modelcontextprotocol.modern.server.McpSyncResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * Maps between Jeffrey's tool SPI ({@code mcp-server}) and the Spring AI / MCP SDK's modern server
 * types, so the hand-written {@link McpToolProvider} toolset serves the modern server unchanged — its
 * closed ($ref-free) schemas, its {@code jeffrey/*} {@code _meta} hints, per-profile scoping and
 * {@link McpToolResult}/{@link McpToolOutcome} conventions all preserved.
 * <p>
 * Jeffrey's schema nodes are {@code tools.jackson} (Jackson 3) {@code ObjectNode}s and the SDK takes
 * {@code Map<String,Object>}; both run on Jackson 3, so the conversion is a plain {@code convertValue}
 * through {@link Json}'s mapper and no schema detail is lost.
 */
final class McpToolBridge {

    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private static final Logger LOG = LoggerFactory.getLogger(McpToolBridge.class);

    private McpToolBridge() {
    }

    /** The {@code tools/list} description of one tool, as the SDK advertises it. */
    static McpSchema.Tool toTool(McpToolSpec spec) {
        McpSchema.Tool.Builder builder = McpSchema.Tool.builder(spec.name(), toMap(spec.inputSchema()))
                .description(spec.description())
                .annotations(toAnnotations(spec.annotations()))
                .meta(toMeta(spec.meta()));
        if (spec.title() != null && !spec.title().isBlank()) {
            builder.title(spec.title());
        }
        if (spec.outputSchema() != null) {
            builder.outputSchema(toMap(spec.outputSchema()));
        }
        return builder.build();
    }

    /**
     * Runs the tool and maps its outcome. A finished result becomes a {@code CallToolResult} (the text
     * and, when present, the structured content); a question becomes an {@code InputRequiredResult}. A
     * client's answers to an earlier question arrive on {@link McpSchema.CallToolRequest#inputResponses()}
     * and the original arguments are re-sent on the retry, so the tool reconstructs everything it needs.
     */
    static McpSyncResponse<McpSchema.CallToolOutcome> handle(
            McpToolProvider toolset, McpRequestContext context, McpSchema.CallToolRequest request) {
        return McpSyncResponse.result(callAndMap(toolset, context, request, McpProgressSink.NONE));
    }

    /**
     * A SLOW tool runs on the streaming thread and its {@link McpCallContext#reportProgress} calls are
     * relayed to the client as {@code notifications/progress} over SSE; the final result closes the stream.
     */
    static McpSyncResponse<McpSchema.CallToolOutcome> handleStreaming(
            McpToolProvider toolset, McpRequestContext context, McpSchema.CallToolRequest request) {
        return McpSyncResponse.streaming(notifier -> callAndMap(toolset, context, request,
                (progress, total, message) -> notifier.progress(progress, total > 0 ? total : null, message)));
    }

    private static McpSchema.CallToolOutcome callAndMap(
            McpToolProvider toolset, McpRequestContext context, McpSchema.CallToolRequest request,
            McpProgressSink sink) {
        JsonNode arguments = Json.toTree(request.arguments());
        String binding = CallBinding.of(request.name(), arguments);
        McpCallContext callContext = toCallContext(context, answersTo(binding, request), sink);
        McpToolOutcome outcome;
        try {
            outcome = toolset.call(request.name(), arguments, callContext);
        } catch (ToolDispatchException e) {
            // UnknownToolException is a ToolDispatchException; both are caller errors (bad name / argument).
            return errorResult(e.getMessage());
        } catch (ToolExecutionException e) {
            // An explicit tool error: its message is the reason the agent reads.
            return errorResult(e.getMessage());
        } catch (RuntimeException e) {
            // Any other failure inside a tool - a validation refusal, a long tool whose work failed - is a
            // CallToolResult with isError carrying the reason, never a JSON-RPC protocol error. The toolset
            // wraps the tool's own exception, so surface the cause's message where there is one.
            Throwable reason = e.getCause() != null ? e.getCause() : e;
            return errorResult(reason.getMessage() != null ? reason.getMessage() : e.getMessage());
        }
        return switch (outcome) {
            case McpToolResult result -> toCallToolResult(result);
            case McpToolOutcome.InputRequired inputRequired -> toInputRequired(inputRequired, binding);
        };
    }

    private static McpSchema.CallToolResult toCallToolResult(McpToolResult result) {
        McpSchema.CallToolResult.Builder builder = McpSchema.CallToolResult.builder()
                .isError(false)
                .addContent(McpSchema.TextContent.builder(result.text()).build());
        if (result.hasStructuredContent()) {
            builder.structuredContent(toMap(result.structuredContent()));
        }
        return builder.build();
    }

    private static McpSchema.InputRequiredResult toInputRequired(
            McpToolOutcome.InputRequired inputRequired, String binding) {
        McpSchema.InputRequiredResult.Builder builder = McpSchema.InputRequiredResult.builder();
        inputRequired.requests().forEach((key, request) -> {
            switch (request) {
                case McpFormElicitation form -> builder.elicit(key, McpSchema.ElicitFormRequest
                        .builder(form.message(), toMap(form.requestedSchema().toJson()))
                        .build());
            }
        });
        // Sealed by the SDK on the way out and opened on the retry, which answersTo compares
        return builder.requestState(binding).build();
    }

    /**
     * The answers a retry carries, when they answer a question this very call asked: the same tool
     * with the same arguments. Any others are left out, so the tool asks about what it is now told
     * to do.
     */
    private static Map<String, Object> answersTo(String binding, McpSchema.CallToolRequest request) {
        if (request.inputResponses() == null || request.inputResponses().isEmpty()) {
            return Map.of();
        }
        if (!binding.equals(request.requestState())) {
            LOG.warn("Ignored answers given to a question about another call: tool={}", request.name());
            return Map.of();
        }
        return request.inputResponses();
    }

    private static McpSchema.CallToolResult errorResult(String message) {
        return McpSchema.CallToolResult.builder()
                .isError(true)
                .addContent(McpSchema.TextContent.builder(message).build())
                .build();
    }

    private static McpCallContext toCallContext(
            McpRequestContext context, Map<String, Object> answers, McpProgressSink sink) {
        return new McpCallContext(
                clientCapabilities(context),
                inputResponses(answers),
                McpTraceContext.from(Json.toTree(context.meta())),
                sink);
    }

    private static McpClientCapabilities clientCapabilities(McpRequestContext context) {
        McpSchema.ClientCapabilities caps = context.clientCapabilities();
        if (caps == null) {
            return McpClientCapabilities.NONE;
        }
        // extensions() is null when the client declared none.
        Set<String> extensions = caps.extensions() == null ? Set.of() : caps.extensions().keySet();
        return new McpClientCapabilities(caps.supportsElicitationForm(), extensions, Json.createObject());
    }

    private static Map<String, McpInputResponse> inputResponses(Map<String, Object> responses) {
        if (responses == null || responses.isEmpty()) {
            return Map.of();
        }
        Map<String, McpInputResponse> parsed = new LinkedHashMap<>();
        responses.forEach((key, value) -> parsed.put(key, McpInputResponse.parse(Json.toTree(value))));
        return parsed;
    }

    private static McpSchema.ToolAnnotations toAnnotations(McpToolAnnotations annotations) {
        return new McpSchema.ToolAnnotations(
                null,
                annotations.readOnly(),
                annotations.destructive(),
                annotations.idempotent(),
                annotations.openWorld());
    }

    /** A Jackson-3 schema object as the {@code Map<String,Object>} the SDK's builders take. */
    private static Map<String, Object> toMap(JsonNode node) {
        return Json.mapper().convertValue(node, MAP_TYPE);
    }

    /**
     * The {@code _meta} map, each {@link JsonNode} value turned into the plain object the SDK serialises,
     * keeping the order Jeffrey built it in (byte-stable {@code _meta}).
     */
    private static Map<String, Object> toMeta(Map<String, JsonNode> meta) {
        Map<String, Object> converted = new LinkedHashMap<>();
        meta.forEach((key, value) -> converted.put(key, Json.mapper().convertValue(value, Object.class)));
        return converted;
    }
}
