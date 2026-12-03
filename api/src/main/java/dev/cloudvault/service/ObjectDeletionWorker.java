package dev.cloudvault.service;

import dev.cloudvault.repository.DeletionQueueItem;
import dev.cloudvault.storage.ObjectStorage;
import io.quarkus.scheduler.Scheduled;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import java.time.Instant;
import java.util.List;
import org.jboss.logging.Logger;

@ApplicationScoped
public class ObjectDeletionWorker {
    private static final Logger LOG = Logger.getLogger(ObjectDeletionWorker.class);
    @Inject ObjectStorage storage;

    @Scheduled(every = "1m", delayed = "30s")
    @Transactional
    void retryPending() { process(DeletionQueueItem.find("order by createdAt").page(0, 20).list()); }

    @Transactional
    public void attemptNow(List<String> keys) {
        if (keys.isEmpty()) return;
        process(DeletionQueueItem.find("objectKey in ?1", keys).list());
    }

    private void process(List<DeletionQueueItem> items) {
        for (DeletionQueueItem item : items) {
            try { storage.delete(item.objectKey); item.delete(); }
            catch (RuntimeException error) {
                item.attempts++; item.lastAttemptAt = Instant.now(); item.lastError = error.getClass().getSimpleName();
                LOG.warnf("Object cleanup attempt %d failed for a queued object (%s)", item.attempts, item.lastError);
            }
        }
    }
}
