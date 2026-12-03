package dev.cloudvault.dto;

import dev.cloudvault.entity.UserNotification;
import java.time.Instant;
import java.util.UUID;

public record NotificationView(UUID id, String title, String body, String type, boolean read, Instant createdAt) {
    public static NotificationView from(UserNotification n) { return new NotificationView(n.id, n.title, n.body, n.type, n.readAt != null, n.createdAt); }
}
