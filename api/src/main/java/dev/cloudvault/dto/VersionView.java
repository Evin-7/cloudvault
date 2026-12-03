package dev.cloudvault.dto;

import dev.cloudvault.entity.DocumentVersion;
import java.time.Instant;
import java.util.UUID;

public record VersionView(UUID id, int versionNumber, String name, String contentType, long size, String checksum, String createdBy, Instant createdAt) {
    public static VersionView from(DocumentVersion version) { return new VersionView(version.id, version.versionNumber, version.name, version.contentType, version.sizeBytes, version.sha256, version.createdBy.fullName, version.createdAt); }
}
