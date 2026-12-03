package dev.cloudvault.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.BatchSize;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "documents")
public class StoredDocument extends PanacheEntityBase {
    @Id public UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "organization_id", nullable = false) public Organization organization;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "folder_id") public FolderEntity folder;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "owner_id", nullable = false) public UserAccount owner;
    @Column(nullable = false, length = 240) public String name;
    @Column(length = 2000) public String description;
    @Column(name = "content_type", nullable = false, length = 120) public String contentType;
    @Column(name = "size_bytes", nullable = false) public long sizeBytes;
    @Column(nullable = false, length = 64) public String sha256;
    @Column(name = "object_key", nullable = false, unique = true, length = 500) public String objectKey;
    @Column(nullable = false, length = 20) public String status = DocumentStatus.ACTIVE.name();
    @Column(nullable = false, length = 80) public String category = "General";
    @Column(name = "legal_hold", nullable = false) public boolean legalHold;
    @Column(nullable = false) public boolean starred;
    @Column(name = "retention_until") public LocalDate retentionUntil;
    @ElementCollection(fetch = FetchType.LAZY) @CollectionTable(name = "document_tags", joinColumns = @JoinColumn(name = "document_id")) @Column(name = "tag", nullable = false, length = 50) @BatchSize(size = 32) public Set<String> tags = new LinkedHashSet<>();
    @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at", nullable = false) public Instant updatedAt = Instant.now();
    @Column(name = "last_accessed_at") public Instant lastAccessedAt;
    @Column(name = "trashed_at") public Instant trashedAt;
    @Column(name = "version_number", nullable = false) public int versionNumber = 1;
    @Version public long version;
}
