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
@Table(name = "sap_sync_runs")
public class SapSyncRun extends PanacheEntityBase {
    @Id public UUID id;
    @Column(name = "organization_id", nullable = false) public UUID organizationId;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "actor_id") public UserAccount actor;
    @Column(name = "document_type", nullable = false, length = 40) public String documentType;
    @Column(name = "external_id", length = 160) public String externalId;
    @Column(name = "display_name", length = 240) public String displayName;
    @Column(nullable = false, length = 24) public String status;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "cloudvault_document_id") public StoredDocument cloudvaultDocument;
    @Column(name = "started_at", nullable = false) public Instant startedAt = Instant.now();
    @Column(name = "completed_at") public Instant completedAt;
    @Column(name = "error_message", length = 240) public String errorMessage;
}
