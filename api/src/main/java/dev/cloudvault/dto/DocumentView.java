package dev.cloudvault.dto;

import dev.cloudvault.entity.StoredDocument;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record DocumentView(UUID id, String name, String description, String contentType, long size,
                           String status, String category, UUID folderId, Instant createdAt, Instant updatedAt,
                           String createdBy, boolean starred, boolean legalHold, LocalDate retentionUntil, List<String> tags, int version) {
    public static DocumentView from(StoredDocument document) {
        return new DocumentView(document.id, document.name, document.description, document.contentType,
                document.sizeBytes, document.status, document.category,
                document.folder == null ? null : document.folder.id, document.createdAt, document.updatedAt,
                document.owner.fullName, document.starred, document.legalHold, document.retentionUntil,
                document.tags.stream().sorted().toList(), document.versionNumber);
    }
}
