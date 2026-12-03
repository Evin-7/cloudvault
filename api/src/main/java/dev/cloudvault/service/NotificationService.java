package dev.cloudvault.service;

import dev.cloudvault.dto.NotificationView;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.entity.UserNotification;
import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class NotificationService {
    @Transactional
    public NotificationsPage list(UserAccount user, int page, int size) {
        long total = UserNotification.count("user.id = ?1 and organization.id = ?2", user.id, user.organization.id);
        long unread = UserNotification.count("user.id = ?1 and organization.id = ?2 and readAt is null", user.id, user.organization.id);
        List<NotificationView> items = UserNotification.<UserNotification>find("user.id = ?1 and organization.id = ?2 order by createdAt desc", user.id, user.organization.id)
                .page(page, size).list().stream().map(NotificationView::from).toList();
        return new NotificationsPage(new PageResponse<>(items, total, page, size), unread);
    }
    @Transactional
    public void read(UserAccount user, UUID id) {
        UserNotification notification = UserNotification.find("id = ?1 and user.id = ?2 and organization.id = ?3", id, user.id, user.organization.id).firstResult();
        if (notification == null) throw new ApiException(Response.Status.NOT_FOUND, "Notification not found");
        if (notification.readAt == null) notification.readAt = Instant.now();
    }
    @Transactional
    public void readAll(UserAccount user) { UserNotification.update("readAt = ?1 where user.id = ?2 and organization.id = ?3 and readAt is null", Instant.now(), user.id, user.organization.id); }
    public record NotificationsPage(PageResponse<NotificationView> page, long unreadCount) {}
}
