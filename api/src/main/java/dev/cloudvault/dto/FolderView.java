package dev.cloudvault.dto;

import dev.cloudvault.entity.FolderEntity;
import java.time.Instant;
import java.util.UUID;

public record FolderView(UUID id, String name, UUID parentId, long documentCount, Instant updatedAt) {
    public static FolderView from(FolderEntity folder, long count) { return new FolderView(folder.id, folder.name, folder.parent == null ? null : folder.parent.id, count, folder.updatedAt); }
}
