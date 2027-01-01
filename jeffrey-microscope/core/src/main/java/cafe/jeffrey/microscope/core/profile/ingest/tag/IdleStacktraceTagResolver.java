/*
 * Jeffrey
 * Copyright (C) 2024 Petr Bouda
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

package cafe.jeffrey.microscope.core.profile.ingest.tag;

import jdk.jfr.consumer.RecordedFrame;
import jdk.jfr.consumer.RecordedMethod;
import jdk.jfr.consumer.RecordedStackTrace;
import cafe.jeffrey.microscope.core.profile.model.FrameType;
import cafe.jeffrey.microscope.core.profile.model.StacktraceTag;

import java.util.List;
import java.util.Map;

public class IdleStacktraceTagResolver implements StacktraceTagResolver {

    private static final String UNSAFE_CLASS = "jdk.internal.misc.Unsafe";

    /** The method each JDK pool parks a worker in while it has no task, by the pool's class. */
    private static final Map<String, String> TASK_WAITS = Map.of(
            "java.util.concurrent.ThreadPoolExecutor", "getTask",
            "java.util.concurrent.ForkJoinPool", "awaitWork");

    @Override
    public StacktraceTag apply(RecordedStackTrace stacktrace) {
        if (isIdleSample(stacktrace)) {
            return StacktraceTag.EXCLUDE_IDLE;
        }

        return null;
    }

    private static boolean isIdleSample(RecordedStackTrace stackTrace) {
        List<RecordedFrame> frames = stackTrace.getFrames();
        for (int i = 0; i < frames.size(); i++) {
            RecordedFrame frame = frames.get(i);
            FrameType frameType = FrameType.fromCode(frame.getType());
            if (frameType.isJavaFrame()) {
                String className = frame.getMethod().getType().getName();
                if (className.equals(UNSAFE_CLASS)) {
                    return isWaitingForTask(frames, i);
                }
                return false;
            }
        }

        return false;
    }

    /**
     * Whether the thread is parked in the executor's own wait for the next task. A task that blocks
     * is parked below an executor too, but above its {@code runWorker}: that is work waiting, not an
     * idle thread, and no task ever runs above the wait.
     */
    private static boolean isWaitingForTask(List<RecordedFrame> frames, int index) {
        for (int i = index; i < frames.size(); ++i) {
            RecordedFrame frame = frames.get(i);
            if (!FrameType.fromCode(frame.getType()).isJavaFrame()) {
                return false;
            }
            RecordedMethod method = frame.getMethod();
            if (method.getName().equals(TASK_WAITS.get(method.getType().getName()))) {
                return true;
            }
        }
        return false;
    }
}
