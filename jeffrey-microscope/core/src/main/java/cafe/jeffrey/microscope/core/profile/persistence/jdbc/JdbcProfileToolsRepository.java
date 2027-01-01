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

package cafe.jeffrey.microscope.core.profile.persistence.jdbc;

import cafe.jeffrey.microscope.core.profile.persistence.api.*;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import cafe.jeffrey.microscope.core.duckdb.GroupLabel;
import cafe.jeffrey.microscope.core.duckdb.StatementLabel;
import cafe.jeffrey.microscope.core.duckdb.client.DatabaseClient;
import cafe.jeffrey.microscope.core.duckdb.client.DatabaseClientProvider;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.StringJoiner;

public class JdbcProfileToolsRepository implements ProfileToolsRepository {

    //language=SQL
    private static final String COUNT_MATCHING_FRAMES = """
            SELECT COUNT(*) FROM frames WHERE class_name LIKE '%' || :pattern || '%'""";

    //language=SQL
    private static final String COUNT_AFFECTED_STACKTRACES = """
            SELECT COUNT(*) FROM stacktraces s
            WHERE EXISTS (
                SELECT 1 FROM unnest(s.frame_hashes) AS t(fh)
                JOIN frames f ON f.frame_hash = fh
                WHERE f.class_name LIKE '%' || :pattern || '%'
            )""";

    //language=SQL
    private static final String SAMPLE_MATCHING_FRAMES = """
            SELECT DISTINCT class_name, method_name
            FROM frames
            WHERE class_name LIKE '%' || :pattern || '%'
            LIMIT :limit""";

    //language=SQL
    private static final String FIND_MATCHING_FRAME_HASHES = """
            SELECT frame_hash FROM frames WHERE class_name LIKE '%' || :pattern || '%'""";

    //language=SQL
    private static final String FIND_AFFECTED_STACKTRACES = """
            SELECT stacktrace_hash, type_id, frame_hashes, tag_ids
            FROM stacktraces
            WHERE EXISTS (
                SELECT 1 FROM unnest(frame_hashes) AS t(fh)
                WHERE fh IN (:matching_hashes)
            )""";

    //language=SQL
    private static final String INSERT_SYNTHETIC_FRAME = """
            INSERT INTO frames (frame_hash, class_name, method_name, frame_type, line_number, bytecode_index)
            VALUES (:frame_hash, :class_name, '', 'Collapsed', 0, 0)
            ON CONFLICT DO NOTHING""";

    /**
     * Set-based re-pointing of events to new stacktrace hashes: one statement per chunk of
     * mappings joined via {@code UPDATE ... FROM (VALUES ...)} instead of one full-table
     * UPDATE per mapping. The placeholder is filled with {@code (:old_N, :new_N)} pairs.
     */
    //language=SQL
    private static final String UPDATE_EVENTS_STACKTRACE_TEMPLATE = """
            UPDATE events_raw SET stacktrace_hash = m.new_hash
            FROM (VALUES %s) AS m(old_hash, new_hash)
            WHERE events_raw.stacktrace_hash = m.old_hash""";

    private static final int UPDATE_MAPPING_CHUNK_SIZE = 1000;

    //language=SQL
    private static final String DELETE_STACKTRACES = """
            DELETE FROM stacktraces WHERE stacktrace_hash IN (:hashes)""";

    //language=SQL
    private static final String INSERT_STACKTRACE = """
            INSERT INTO stacktraces (stacktrace_hash, type_id, frame_hashes, tag_ids)
            VALUES (:hash, :type_id, :frame_hashes::BIGINT[], :tag_ids::INTEGER[])
            ON CONFLICT DO NOTHING""";

    //language=SQL
    private static final String DELETE_EVENTS_BY_STACKTRACES = """
            DELETE FROM events_raw WHERE stacktrace_hash IN (:hashes)""";

    //language=SQL
    private static final String DELETE_ORPHANED_STACKTRACES = """
            DELETE FROM stacktraces
            WHERE stacktrace_hash NOT IN (
                SELECT DISTINCT stacktrace_hash FROM events WHERE stacktrace_hash IS NOT NULL
            )""";

    //language=SQL
    private static final String DELETE_ORPHANED_FRAMES = """
            DELETE FROM frames
            WHERE frame_hash NOT IN (
                SELECT DISTINCT unnest(frame_hashes) FROM stacktraces
            )""";

    //language=SQL
    private static final String DELETE_ORPHANED_THREADS = """
            DELETE FROM threads
            WHERE thread_hash NOT IN (
                SELECT DISTINCT thread_hash FROM events WHERE thread_hash IS NOT NULL
            )""";

    private final DatabaseClient databaseClient;
    private final FramesCacheSlot framesCacheSlot;

    public JdbcProfileToolsRepository(DatabaseClientProvider databaseClientProvider, FramesCacheSlot framesCacheSlot) {
        this.databaseClient = databaseClientProvider.provide(GroupLabel.PROFILE_TOOLS);
        this.framesCacheSlot = framesCacheSlot;
    }

    @Override
    public int countMatchingFrames(String classNamePattern) {
        var params = new MapSqlParameterSource().addValue("pattern", classNamePattern);
        return (int) databaseClient.queryLong(StatementLabel.TOOLS_COUNT_MATCHING_FRAMES, COUNT_MATCHING_FRAMES, params);
    }

    @Override
    public int countAffectedStacktraces(String classNamePattern) {
        var params = new MapSqlParameterSource().addValue("pattern", classNamePattern);
        return (int) databaseClient.queryLong(StatementLabel.TOOLS_COUNT_AFFECTED_STACKTRACES, COUNT_AFFECTED_STACKTRACES, params);
    }

    @Override
    public List<FrameSample> sampleMatchingFrames(String classNamePattern, int limit) {
        var params = new MapSqlParameterSource()
                .addValue("pattern", classNamePattern)
                .addValue("limit", limit);

        return databaseClient.query(StatementLabel.TOOLS_SAMPLE_MATCHING_FRAMES, SAMPLE_MATCHING_FRAMES, params,
                (rs, _) -> new FrameSample(rs.getString("class_name"), rs.getString("method_name")));
    }

    @Override
    public List<Long> findMatchingFrameHashes(String classNamePattern) {
        var params = new MapSqlParameterSource().addValue("pattern", classNamePattern);

        return databaseClient.query(StatementLabel.TOOLS_FIND_MATCHING_FRAME_HASHES, FIND_MATCHING_FRAME_HASHES, params,
                (rs, _) -> rs.getLong("frame_hash"));
    }

    @Override
    public List<StacktraceRecord> findAffectedStacktraces(List<Long> matchingFrameHashes) {
        var params = new MapSqlParameterSource().addValue("matching_hashes", matchingFrameHashes);

        return databaseClient.query(StatementLabel.TOOLS_FIND_AFFECTED_STACKTRACES, FIND_AFFECTED_STACKTRACES, params,
                (rs, _) -> new StacktraceRecord(
                        rs.getLong("stacktrace_hash"),
                        rs.getInt("type_id"),
                        toLongArray(rs, "frame_hashes"),
                        toIntArray(rs, "tag_ids")));
    }

    @Override
    public void insertSyntheticFrame(long frameHash, String className) {
        var params = new MapSqlParameterSource()
                .addValue("frame_hash", frameHash)
                .addValue("class_name", className);

        databaseClient.update(StatementLabel.TOOLS_INSERT_SYNTHETIC_FRAME, INSERT_SYNTHETIC_FRAME, params);
        // The cached frames don't contain the new synthetic frame — the next request must reload them
        framesCacheSlot.invalidate();
    }

    @Override
    public void applyStacktraceTransformation(Map<Long, Long> oldToNewHashMapping, List<StacktraceRecord> newStacktraces) {
        // Insert new stacktraces first, in a single batched statement
        if (!newStacktraces.isEmpty()) {
            SqlParameterSource[] insertParams = newStacktraces.stream()
                    .map(st -> (SqlParameterSource) new MapSqlParameterSource()
                            .addValue("hash", st.stacktraceHash())
                            .addValue("type_id", st.typeId())
                            .addValue("frame_hashes", Arrays.toString(st.frameHashes()))
                            .addValue("tag_ids", Arrays.toString(st.tagIds())))
                    .toArray(SqlParameterSource[]::new);

            databaseClient.batchInsert(StatementLabel.TOOLS_INSERT_STACKTRACE, INSERT_STACKTRACE, insertParams);
        }

        // Update events to point to new stacktrace hashes — one set-based statement per chunk
        List<Map.Entry<Long, Long>> mappings = List.copyOf(oldToNewHashMapping.entrySet());
        for (int from = 0; from < mappings.size(); from += UPDATE_MAPPING_CHUNK_SIZE) {
            int to = Math.min(from + UPDATE_MAPPING_CHUNK_SIZE, mappings.size());
            updateEventsStacktraceChunk(mappings.subList(from, to));
        }

        // Delete old stacktraces that are no longer referenced. One that is also a target of the
        // transformation is where events point now, so it stays.
        Set<Long> replaced = new HashSet<>(oldToNewHashMapping.keySet());
        replaced.removeAll(Set.copyOf(oldToNewHashMapping.values()));
        if (!replaced.isEmpty()) {
            var deleteParams = new MapSqlParameterSource().addValue("hashes", replaced);
            databaseClient.update(StatementLabel.TOOLS_DELETE_STACKTRACES, DELETE_STACKTRACES, deleteParams);
        }

        // Transformations change the frame/stacktrace landscape — drop the cached frames
        framesCacheSlot.invalidate();
    }

    private void updateEventsStacktraceChunk(List<Map.Entry<Long, Long>> mappings) {
        StringJoiner valueRows = new StringJoiner(", ");
        MapSqlParameterSource params = new MapSqlParameterSource();

        for (int i = 0; i < mappings.size(); i++) {
            Map.Entry<Long, Long> mapping = mappings.get(i);
            valueRows.add("(:old_" + i + ", :new_" + i + ")");
            params.addValue("old_" + i, mapping.getKey());
            params.addValue("new_" + i, mapping.getValue());
        }

        String sql = UPDATE_EVENTS_STACKTRACE_TEMPLATE.formatted(valueRows.toString());
        databaseClient.update(StatementLabel.TOOLS_UPDATE_EVENTS_STACKTRACE, sql, params);
    }

    @Override
    public void deleteEventsByStacktraces(List<Long> stacktraceHashes) {
        var params = new MapSqlParameterSource().addValue("hashes", stacktraceHashes);
        databaseClient.update(StatementLabel.TOOLS_DELETE_EVENTS_BY_STACKTRACES, DELETE_EVENTS_BY_STACKTRACES, params);
    }

    @Override
    public long deleteOrphanedStacktraces() {
        return databaseClient.update(StatementLabel.TOOLS_DELETE_ORPHANED_STACKTRACES, DELETE_ORPHANED_STACKTRACES, new MapSqlParameterSource());
    }

    @Override
    public long deleteOrphanedFrames() {
        long deleted = databaseClient.update(StatementLabel.TOOLS_DELETE_ORPHANED_FRAMES, DELETE_ORPHANED_FRAMES, new MapSqlParameterSource());
        framesCacheSlot.invalidate();
        return deleted;
    }

    @Override
    public long deleteOrphanedThreads() {
        return databaseClient.update(StatementLabel.TOOLS_DELETE_ORPHANED_THREADS, DELETE_ORPHANED_THREADS, new MapSqlParameterSource());
    }

    private static long[] toLongArray(ResultSet rs, String column) throws SQLException {
        Array array = rs.getArray(column);
        if (array == null) {
            return new long[0];
        }
        Object[] objects = (Object[]) array.getArray();
        return Arrays.stream(objects)
                .mapToLong(o -> ((Number) o).longValue())
                .toArray();
    }

    private static int[] toIntArray(ResultSet rs, String column) throws SQLException {
        Array array = rs.getArray(column);
        if (array == null) {
            return new int[0];
        }
        Object[] objects = (Object[]) array.getArray();
        return Arrays.stream(objects)
                .mapToInt(o -> ((Number) o).intValue())
                .toArray();
    }

}
