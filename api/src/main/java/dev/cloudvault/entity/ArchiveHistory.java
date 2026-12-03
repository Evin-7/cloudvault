package dev.cloudvault.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "document_archive_history")
public class ArchiveHistory extends PanacheEntityBase {
    @Id public UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "organization_id", nullable = false) public Organization organization;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "document_id", nullable = false) public StoredDocument document;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "actor_id") public UserAccount actor;
    @Column(nullable = false, length = 20) public String action;
    @Column(length = 240) public String reason;
    @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
}
