package dev.cloudvault.service;

import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.entity.AuditEvent;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.UserAccount;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class AuditService {
    @Transactional
    public void record(Organization organization, UserAccount actor, String actorName, String action,
                       String entityType, UUID entityId, String entityName, String outcome) {
        AuditEvent event = new AuditEvent();
        event.id = UUID.randomUUID(); event.organization = organization; event.actor = actor;
        event.actorName = safe(actorName, 120); event.action = safe(action, 80); event.entityType = safe(entityType, 40);
        event.entityId = entityId; event.entityName = entityName == null ? null : safe(entityName, 240);
        event.outcome = safe(outcome, 20); event.createdAt = Instant.now(); event.persist();
    }

    @Transactional
    public void failedLogin() {
        record(null, null, "Unauthenticated", "LOGIN_FAILED", "SESSION", null, null, "DENIED");
    }

    public PageResponse<AuditView> list(UUID organizationId, int page, int size, String query, String action) {
        StringBuilder where = new StringBuilder("organization.id = :orgId");
        java.util.Map<String, Object> params = new java.util.HashMap<>();
        params.put("orgId", organizationId);
        if (query != null && !query.isBlank()) { where.append(" and (lower(actorName) like :q or lower(entityName) like :q)"); params.put("q", "%" + query.toLowerCase() + "%"); }
        if (action != null && !action.isBlank()) { where.append(" and action = :action"); params.put("action", action); }
        var queryBuilder = AuditEvent.<AuditEvent>find(where.toString(), params);
        long total = queryBuilder.count();
        List<AuditView> items = queryBuilder.page(page, size).list().stream().map(AuditView::from).toList();
        return new PageResponse<>(items, total, page, size);
    }

    public String export(UUID organizationId) {
        List<AuditEvent> events = AuditEvent.<AuditEvent>find("organization.id = ?1 order by createdAt desc", organizationId).page(0, 5000).list();
        StringBuilder output = new StringBuilder("timestamp,actor,action,entity,outcome\n");
        for (AuditEvent event : events) output.append(csv(event.createdAt.toString())).append(',').append(csv(event.actorName)).append(',').append(csv(event.action)).append(',').append(csv(event.entityName)).append(',').append(csv(event.outcome)).append('\n');
        return output.toString();
    }

    private static String safe(String value, int max) { return value == null ? "unknown" : value.substring(0, Math.min(value.length(), max)); }
    private static String csvSafe(String value) { return value != null && !value.isEmpty() && "=+-@".indexOf(value.charAt(0)) >= 0 ? "'" + value : value; }
    private static String csv(String value) { String safe = csvSafe(value == null ? "" : value); return "\"" + safe.replace("\"", "\"\"") + "\""; }

    public record AuditView(UUID id, String actorName, String action, String entityName, String outcome, Instant createdAt) {
        static AuditView from(AuditEvent event) { return new AuditView(event.id, event.actorName, event.action, event.entityName, event.outcome, event.createdAt); }
    }
}
