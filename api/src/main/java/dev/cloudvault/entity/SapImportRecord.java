package dev.cloudvault.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.FetchType;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sap_imports", uniqueConstraints = @UniqueConstraint(name = "uq_sap_import_external", columnNames = {"organization_id", "document_type", "external_id"}))
public class SapImportRecord extends PanacheEntityBase {
    @Id public UUID id;
    @Column(name = "organization_id", nullable = false) public UUID organizationId;
    @Column(name = "document_type", nullable = false, length = 40) public String documentType;
    @Column(name = "external_id", nullable = false, length = 160) public String externalId;
    @Column(nullable = false, length = 24) public String status;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "document_id") public StoredDocument document;
    @Column(name = "first_imported_at", nullable = false) public Instant firstImportedAt = Instant.now();
    @Column(name = "last_synced_at") public Instant lastSyncedAt;
    @Column(name = "last_error", length = 240) public String lastError;
}
