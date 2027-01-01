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

package cafe.jeffrey.volumescheduler.retention;

import cafe.jeffrey.shared.volume.layout.SessionDeletion;
import cafe.jeffrey.volumescheduler.volume.ProjectInstance;
import cafe.jeffrey.volumescheduler.volume.ProjectRef;
import cafe.jeffrey.volumescheduler.volume.RecordingSession;
import cafe.jeffrey.volumescheduler.volume.RecordingSessionFile;
import cafe.jeffrey.volumescheduler.volume.VolumeProject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * One project's retention pass: the project's sessions listed once, with their files, and every
 * deletion made through here so the listing keeps saying what is left. A rule applied after
 * another therefore sees what the earlier one freed, and the storage figure measured at the end
 * is what remains on disk.
 */
final class RetentionPass {

    private static final Logger LOG = LoggerFactory.getLogger(RetentionPass.class);

    /**
     * What a pass did to one project.
     *
     * @param remaining the sessions left once every rule ran, with their files
     */
    record Outcome(int sessionsDeleted, int filesDeleted, int instancesDeleted, List<RecordingSession> remaining) {
    }

    private final VolumeProject project;
    private final Instant now;
    private final List<RecordingSession> sessions;

    private int sessionsDeleted;
    private int filesDeleted;
    private int instancesDeleted;

    /** Lists the project's sessions with their files: the one walk of its directories this pass makes. */
    RetentionPass(VolumeProject project, Instant now) {
        this.project = project;
        this.now = now;
        this.sessions = new ArrayList<>(project.sessions());
    }

    ProjectRef project() {
        return project.ref();
    }

    /** The project as structured log keys, for the rules' own log lines. */
    String logScope() {
        return project.ref().logScope();
    }

    Instant now() {
        return now;
    }

    /** The sessions still there, as a copy a rule may iterate while it deletes. */
    List<RecordingSession> sessions() {
        return List.copyOf(sessions);
    }

    /**
     * The project's instances as the volume says now — read again on every call on purpose, so a
     * rule sees the instances the rules before it deleted along with their last session.
     */
    List<ProjectInstance> instances() {
        return project.instances();
    }

    long totalSizeBytes() {
        return sessions.stream()
                .mapToLong(RecordingSession::totalSizeBytes)
                .sum();
    }

    /**
     * Deletes a whole session, and its instance's directory with it when that was the last one. A
     * failure is logged and the next pass tries again: one session that cannot be deleted must not
     * keep the rest of the project on disk.
     *
     * @return whether it was deleted; one already gone, or not deletable, frees nothing
     */
    boolean deleteSession(RecordingSession session) {
        SessionDeletion deletion;
        try {
            deletion = project.deleteSession(session.id());
        } catch (RuntimeException e) {
            LOG.warn("Failed to delete session directory: {} session_id={}", logScope(), session.id(), e);
            return false;
        }
        if (deletion.deleted()) {
            sessions.remove(session);
            sessionsDeleted++;
        }
        if (deletion.instanceDeleted()) {
            instancesDeleted++;
        }
        return deletion.deleted();
    }

    /**
     * Deletes some files of a session; the session stays, without them. A failure is logged and the
     * next pass tries again.
     *
     * @return whether they were deleted
     */
    boolean deleteFiles(RecordingSession session, List<RecordingSessionFile> files) {
        if (files.isEmpty()) {
            return false;
        }
        List<String> ids = files.stream()
                .map(RecordingSessionFile::id)
                .toList();
        try {
            project.deleteFiles(session.id(), ids);
        } catch (RuntimeException e) {
            LOG.warn("Failed to delete files of a session: {} session_id={} file_ids={}",
                    logScope(), session.id(), ids, e);
            return false;
        }
        filesDeleted += files.size();
        sessions.set(sessions.indexOf(session), session.withoutFiles(ids));
        return true;
    }

    /**
     * Deletes an instance's directory unless it holds a session or cannot be listed; a failure is
     * logged and the next pass tries again.
     *
     * @return whether it was deleted
     */
    boolean deleteInstance(String instanceId) {
        try {
            if (project.deleteInstance(instanceId)) {
                instancesDeleted++;
                return true;
            }
        } catch (RuntimeException e) {
            LOG.warn("Failed to delete instance directory: {} instance_id={}", logScope(), instanceId, e);
        }
        return false;
    }

    Outcome outcome() {
        return new Outcome(sessionsDeleted, filesDeleted, instancesDeleted, List.copyOf(sessions));
    }
}
