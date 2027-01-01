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

package cafe.jeffrey.microscope.core.profile.ingest.tag;

import cafe.jeffrey.microscope.core.profile.model.FrameType;
import cafe.jeffrey.microscope.core.profile.model.StacktraceTag;
import jdk.jfr.consumer.RecordedClass;
import jdk.jfr.consumer.RecordedFrame;
import jdk.jfr.consumer.RecordedMethod;
import jdk.jfr.consumer.RecordedStackTrace;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Idle is a pooled thread waiting for a task, told from one whose task is waiting. The stacks are
 * the JDK's, top frame first, with the frame types async-profiler gives a parked thread.
 */
class IdleStacktraceTagResolverTest {

    private static final RecordedFrame FUTEX = frame("", "__futex_abstimed_wait", FrameType.NATIVE);
    private static final RecordedFrame PARK = java("jdk.internal.misc.Unsafe", "park");
    private static final RecordedFrame LOCK_SUPPORT = java("java.util.concurrent.locks.LockSupport", "park");
    private static final RecordedFrame QUEUE_TAKE = java("java.util.concurrent.LinkedBlockingQueue", "take");
    private static final RecordedFrame GET_TASK = java("java.util.concurrent.ThreadPoolExecutor", "getTask");
    private static final RecordedFrame POOL_RUN_WORKER = java("java.util.concurrent.ThreadPoolExecutor", "runWorker");
    private static final RecordedFrame AWAIT_WORK = java("java.util.concurrent.ForkJoinPool", "awaitWork");
    private static final RecordedFrame FORK_JOIN_RUN_WORKER = java("java.util.concurrent.ForkJoinPool", "runWorker");
    private static final RecordedFrame THREAD_RUN = java("java.lang.Thread", "run");

    private final IdleStacktraceTagResolver resolver = new IdleStacktraceTagResolver();

    private static RecordedFrame java(String className, String method) {
        return frame(className, method, FrameType.JIT_COMPILED);
    }

    private static RecordedFrame frame(String className, String methodName, FrameType type) {
        RecordedClass clazz = mock(RecordedClass.class);
        when(clazz.getName()).thenReturn(className);
        RecordedMethod method = mock(RecordedMethod.class);
        when(method.getType()).thenReturn(clazz);
        when(method.getName()).thenReturn(methodName);
        RecordedFrame frame = mock(RecordedFrame.class);
        when(frame.getMethod()).thenReturn(method);
        when(frame.getType()).thenReturn(type.code());
        return frame;
    }

    private StacktraceTag tagOf(RecordedFrame... frames) {
        List<RecordedFrame> stack = Stream.concat(Stream.of(FUTEX, PARK), Stream.of(frames)).toList();
        RecordedStackTrace stacktrace = mock(RecordedStackTrace.class);
        when(stacktrace.getFrames()).thenReturn(stack);
        return resolver.apply(stacktrace);
    }

    @Nested
    class WaitingForATask {

        @Test
        void aThreadPoolWorkerIsIdle() {
            assertEquals(StacktraceTag.EXCLUDE_IDLE,
                    tagOf(LOCK_SUPPORT, QUEUE_TAKE, GET_TASK, POOL_RUN_WORKER, THREAD_RUN));
        }

        @Test
        void aPoolOverAQueueOfItsOwnIsIdle() {
            assertEquals(StacktraceTag.EXCLUDE_IDLE,
                    tagOf(LOCK_SUPPORT, java("com.example.PriorityQueue", "take"), GET_TASK, POOL_RUN_WORKER, THREAD_RUN));
        }

        @Test
        void aForkJoinWorkerIsIdle() {
            assertEquals(StacktraceTag.EXCLUDE_IDLE, tagOf(AWAIT_WORK, FORK_JOIN_RUN_WORKER));
        }
    }

    @Nested
    class ATaskThatWaits {

        @Test
        void onALockIsNotIdle() {
            assertNull(tagOf(
                    LOCK_SUPPORT,
                    java("java.util.concurrent.locks.ReentrantLock", "lock"),
                    java("com.example.OrderService", "reserve"),
                    POOL_RUN_WORKER,
                    THREAD_RUN));
        }

        /** Nothing but java.util.concurrent between the park and the pool, and still a task. */
        @Test
        void onAFutureHandedToThePoolIsNotIdle() {
            assertNull(tagOf(
                    LOCK_SUPPORT,
                    java("java.util.concurrent.FutureTask", "get"),
                    java("java.util.concurrent.FutureTask", "run"),
                    POOL_RUN_WORKER,
                    THREAD_RUN));
        }

        @Test
        void inAForkJoinPoolIsNotIdle() {
            assertNull(tagOf(
                    LOCK_SUPPORT,
                    java("java.util.concurrent.ForkJoinPool", "managedBlock"),
                    java("java.util.concurrent.CompletableFuture", "join"),
                    java("com.example.OrderService", "reserve"),
                    FORK_JOIN_RUN_WORKER));
        }
    }
}
