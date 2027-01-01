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

package cafe.jeffrey.microscope.core.profile.tools.collapse;

import cafe.jeffrey.microscope.core.duckdb.client.DatabaseClientProvider;
import cafe.jeffrey.microscope.core.profile.persistence.api.ProfileCacheRepository;
import cafe.jeffrey.microscope.core.profile.persistence.jdbc.FramesCacheSlot;
import cafe.jeffrey.microscope.core.profile.persistence.jdbc.JdbcProfileToolsRepository;
import cafe.jeffrey.microscope.core.profile.persistence.jdbc.SingleSlotFramesCache;
import cafe.jeffrey.microscope.core.profile.tools.collapse.CollapseFramesManager.CollapseApplyResult;
import cafe.jeffrey.microscope.core.profile.tools.collapse.CollapseFramesManager.CollapseRequest;
import cafe.jeffrey.microscope.core.test.DuckDBTest;
import cafe.jeffrey.microscope.core.test.TestUtils;
import org.junit.jupiter.api.Test;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;

/**
 * Collapsing twice: the label usually names the pattern it replaced, so a second run matches the
 * frames the first one put there.
 */
@DuckDBTest(migration = "classpath:db/migration/profile")
class CollapseFramesManagerRerunTest {

    private static final String TEST_DATA = "sql/tools/insert-frames-stacktraces-events.sql";

    private static final String EVENTS_WITHOUT_THEIR_STACK = """
            SELECT COUNT(*) FROM events_raw e
            WHERE e.stacktrace_hash IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM stacktraces s WHERE s.stacktrace_hash = e.stacktrace_hash)""";

    private static final CollapseRequest USER_SERVICE =
            new CollapseRequest(List.of("UserService"), "[collapsed] UserService");

    private static CollapseFramesManager manager(DataSource dataSource) {
        return new CollapseFramesManager(
                new JdbcProfileToolsRepository(
                        new DatabaseClientProvider(dataSource),
                        new FramesCacheSlot(new SingleSlotFramesCache(), dataSource)),
                mock(ProfileCacheRepository.class));
    }

    private static long count(DataSource dataSource, String sql) throws SQLException {
        try (Connection connection = dataSource.getConnection();
             Statement statement = connection.createStatement();
             ResultSet resultSet = statement.executeQuery(sql)) {
            resultSet.next();
            return resultSet.getLong(1);
        }
    }

    @Test
    void keepsTheStacksAnEarlierRunCollapsed(DataSource dataSource) throws SQLException {
        TestUtils.executeSql(dataSource, TEST_DATA);
        CollapseFramesManager manager = manager(dataSource);

        // 2001 and 2002 differ in their UserService frame alone, so they become one stack
        assertEquals(new CollapseApplyResult(2, 1), manager.execute(USER_SERVICE));
        long stacks = count(dataSource, "SELECT COUNT(*) FROM stacktraces");

        assertEquals(new CollapseApplyResult(0, 0), manager.execute(USER_SERVICE));

        assertEquals(stacks, count(dataSource, "SELECT COUNT(*) FROM stacktraces"));
        assertEquals(0, count(dataSource, EVENTS_WITHOUT_THEIR_STACK));
    }
}
