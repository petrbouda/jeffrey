/*
 * Jeffrey
 * Copyright (C) 2025 Petr Bouda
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

package cafe.jeffrey.microscope.core.manager.download;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Consumer;

/**
 * Represents a download task for downloading files from a connector workspace.
 * Tracks progress for parallel downloads and notifies listeners of updates.
 * Thread-safe for concurrent file downloads.
 */
public class DownloadTask implements ProgressCallback {

    private final String taskId;
    private final String sessionId;
    private final List<String> fileIds;
    private final Clock clock;
    private final Instant createdAt;

    // Thread-safe progress tracking for parallel downloads
    private final ConcurrentHashMap<String, FileProgress> activeFiles;
    private final List<FileProgress> pendingFiles;
    private final List<FileProgress> completedFiles;
    private final AtomicLong completedBytes;
    private final AtomicInteger completedCount;
    private final AtomicInteger totalFiles;
    private final AtomicLong totalBytes;

    private final List<Consumer<DownloadProgress>> progressListeners;
    private final AtomicBoolean cancelled;
    private volatile CompletableFuture<Void> downloadFuture;
    private volatile DownloadTaskStatus status;
    private volatile String errorMessage;
    // Set once, when the task reaches a terminal status: the registry ages finished tasks by it
    private volatile Instant completedAt;

    public DownloadTask(
            String sessionId,
            List<String> fileIds,
            Clock clock) {
        this.taskId = UUID.randomUUID().toString();
        this.sessionId = sessionId;
        this.fileIds = List.copyOf(fileIds);
        this.clock = clock;
        this.createdAt = clock.instant();

        this.activeFiles = new ConcurrentHashMap<>();
        this.pendingFiles = new CopyOnWriteArrayList<>();
        this.completedFiles = new CopyOnWriteArrayList<>();
        this.completedBytes = new AtomicLong(0);
        this.completedCount = new AtomicInteger(0);
        this.totalFiles = new AtomicInteger(0);
        this.totalBytes = new AtomicLong(0);

        this.progressListeners = new CopyOnWriteArrayList<>();
        this.cancelled = new AtomicBoolean(false);
        this.status = DownloadTaskStatus.PENDING;
    }

    public String getTaskId() {
        return taskId;
    }

    public String getSessionId() {
        return sessionId;
    }

    public List<String> getFileIds() {
        return fileIds;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public DownloadProgress getCurrentProgress() {
        return buildProgress();
    }

    public void setDownloadFuture(CompletableFuture<Void> future) {
        this.downloadFuture = future;
    }

    /**
     * Adds a listener that will be notified of progress updates.
     */
    public void addProgressListener(Consumer<DownloadProgress> listener) {
        progressListeners.add(listener);
        // Immediately send current progress to the new listener
        listener.accept(buildProgress());
    }

    /**
     * Removes a progress listener.
     */
    public void removeProgressListener(Consumer<DownloadProgress> listener) {
        progressListeners.remove(listener);
    }

    /**
     * Cancels the download task.
     */
    public void cancel() {
        if (cancelled.compareAndSet(false, true)) {
            if (downloadFuture != null) {
                downloadFuture.cancel(true);
            }
            finish(DownloadTaskStatus.CANCELLED, null);
        }
    }

    /**
     * Returns true if the task has been cancelled.
     */
    @Override
    public boolean isCancelled() {
        return cancelled.get();
    }

    /**
     * Builds the current progress snapshot from thread-safe state.
     */
    private DownloadProgress buildProgress() {
        // Snapshot of active files
        List<FileProgress> activeDownloads = new ArrayList<>(activeFiles.values());
        List<FileProgress> completed = List.copyOf(completedFiles);
        List<FileProgress> pending = List.copyOf(pendingFiles);

        // Calculate total downloaded bytes: completed + active files progress
        long activeBytes = activeDownloads.stream()
                .mapToLong(FileProgress::downloadedBytes)
                .sum();
        long downloadedBytes = completedBytes.get() + activeBytes;

        int percentComplete = 0;
        long total = totalBytes.get();
        if (total > 0) {
            percentComplete = (int) Math.min(100, (downloadedBytes * 100) / total);
        }

        return new DownloadProgress(
                taskId,
                sessionId,
                status,
                totalFiles.get(),
                completedCount.get(),
                activeDownloads,
                completed,
                pending,
                total,
                downloadedBytes,
                percentComplete,
                errorMessage,
                createdAt,
                completedAt
        );
    }

    private void notifyListeners() {
        DownloadProgress progress = buildProgress();
        for (Consumer<DownloadProgress> listener : progressListeners) {
            try {
                listener.accept(progress);
            } catch (Exception e) {
                // Log but don't propagate listener errors
            }
        }
    }

    // ProgressCallback implementation

    @Override
    public void onStart(int totalFiles, long totalBytes) {
        this.totalFiles.set(totalFiles);
        this.totalBytes.set(totalBytes);
        advance(DownloadTaskStatus.DOWNLOADING);
        notifyListeners();
    }

    @Override
    public void onFilesDiscovered(List<FileProgress> pendingFiles) {
        this.pendingFiles.addAll(pendingFiles);
        notifyListeners();
    }

    @Override
    public void onFileStart(String fileName, long fileSize) {
        pendingFiles.removeIf(f -> f.fileName().equals(fileName));
        activeFiles.put(fileName, FileProgress.starting(fileName, fileSize));
        notifyListeners();
    }

    @Override
    public void onFileProgress(String fileName, long bytesDownloaded) {
        activeFiles.computeIfPresent(fileName, (k, v) -> v.withProgress(bytesDownloaded));
        notifyListeners();
    }

    @Override
    public void onFileComplete(String fileName) {
        FileProgress completed = activeFiles.remove(fileName);
        if (completed != null) {
            completedFiles.add(new FileProgress(
                    completed.fileName(),
                    completed.fileSize(),
                    completed.fileSize(),
                    FileProgressStatus.COMPLETED
            ));
            completedBytes.addAndGet(completed.fileSize());
            completedCount.incrementAndGet();
        }
        notifyListeners();
    }

    @Override
    public void onFileError(String fileName, String errorMessage) {
        FileProgress failed = activeFiles.remove(fileName);
        if (failed != null) {
            // Track partial bytes from failed file
            completedBytes.addAndGet(failed.downloadedBytes());
        }
        // Note: For parallel downloads, we continue with other files
        // The overall task only fails if explicitly marked as failed
        notifyListeners();
    }

    @Override
    public void onProcessing() {
        advance(DownloadTaskStatus.PROCESSING);
        activeFiles.clear();
        pendingFiles.clear();
        notifyListeners();
    }

    @Override
    public void onComplete() {
        activeFiles.clear();
        pendingFiles.clear();
        finish(DownloadTaskStatus.COMPLETED, null);
    }

    @Override
    public void onError(String errorMessage) {
        finish(DownloadTaskStatus.FAILED, errorMessage);
    }

    private synchronized void advance(DownloadTaskStatus next) {
        if (!status.isTerminal()) {
            status = next;
        }
    }

    /**
     * The first end is the task's only one: a cancelled download still winds down on its own thread,
     * and what it reports from there must not turn the cancellation into a failure.
     */
    private void finish(DownloadTaskStatus terminalStatus, String error) {
        synchronized (this) {
            if (status.isTerminal()) {
                return;
            }
            errorMessage = error;
            completedAt = clock.instant();
            status = terminalStatus;
        }
        notifyListeners();
    }
}
