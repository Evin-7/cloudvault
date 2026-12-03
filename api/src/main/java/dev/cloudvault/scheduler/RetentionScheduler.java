package dev.cloudvault.scheduler;

import dev.cloudvault.service.RetentionService;
import io.quarkus.scheduler.Scheduled;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jboss.logging.Logger;

@ApplicationScoped
public class RetentionScheduler {
    private static final Logger LOG = Logger.getLogger(RetentionScheduler.class);
    @Inject RetentionService retention;
    @Scheduled(every = "1h", delayed = "2m")
    void archiveExpiredDocuments() {
        int count = retention.archiveDue();
        if (count > 0) LOG.infof("Archived %d documents whose retention date was reached", count);
    }
}
