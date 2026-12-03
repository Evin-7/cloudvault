package dev.cloudvault.repository;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "object_deletion_queue")
public class DeletionQueueItem extends PanacheEntityBase {
    @Id public UUID id;
    @Column(name = "object_key", nullable = false, unique = true, length = 500) public String objectKey;
    @Column(nullable = false) public int attempts;
    @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    @Column(name = "last_attempt_at") public Instant lastAttemptAt;
    @Column(name = "last_error", length = 160) public String lastError;
}
