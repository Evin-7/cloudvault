package dev.cloudvault.service;

import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.RetentionPolicyView;
import dev.cloudvault.entity.ArchiveHistory;
import dev.cloudvault.entity.Category;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.RetentionPolicy;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class RetentionService {
    @Inject AuditService audit;
    @Inject EntityManager entityManager;
    @Transactional
    public PageResponse<RetentionPolicyView> list(UUID organizationId, int page, int size) {
        long total = RetentionPolicy.count("organization.id = ?1", organizationId);
        List<RetentionPolicyView> items = RetentionPolicy.<RetentionPolicy>find("organization.id = ?1 order by category", organizationId).page(page, size).list().stream().map(RetentionPolicyView::from).toList();
        return new PageResponse<>(items, total, page, size);
    }
    @Transactional
    public RetentionPolicyView upsert(Organization organization, UserAccount actor, String category, int days, boolean enabled) {
        if (days < 1 || days > 36500) throw new ApiException(Response.Status.BAD_REQUEST, "Retention must be between 1 and 36,500 days");
        if (Category.find("organization.id = ?1 and name = ?2", organization.id, category).firstResult() == null) throw new ApiException(Response.Status.BAD_REQUEST, "Choose a category in this workspace");
        RetentionPolicy policy = RetentionPolicy.find("organization.id = ?1 and category = ?2", organization.id, category).firstResult();
        if (policy == null) { policy = new RetentionPolicy(); policy.id = UUID.randomUUID(); policy.organization = organization; policy.category = category; policy.createdAt = Instant.now(); }
        policy.retentionDays = days; policy.enabled = enabled; policy.updatedAt = Instant.now(); policy.persist();
        if (enabled) entityManager.createNativeQuery("update documents set retention_until = (created_at at time zone 'UTC')::date + cast(:days as integer) where organization_id = :org and category = :category and status = 'ACTIVE' and legal_hold = false")
                .setParameter("days", days).setParameter("org", organization.id).setParameter("category", category).executeUpdate();
        else StoredDocument.update("retentionUntil = null where organization.id = ?1 and category = ?2 and status = 'ACTIVE' and legalHold = false", organization.id, category);
        audit.record(organization, actor, actor.fullName, "RETENTION_POLICY_CHANGED", "RETENTION_POLICY", policy.id, category, "SUCCESS");
        return RetentionPolicyView.from(policy);
    }
    @Transactional
    public int archiveDue() {
        List<StoredDocument> due = StoredDocument.find("status = 'ACTIVE' and legalHold = false and retentionUntil is not null and retentionUntil <= ?1", LocalDate.now(ZoneOffset.UTC)).page(0, 100).list();
        int archived = 0;
        for (StoredDocument document : due) {
            document.status = "ARCHIVED"; document.updatedAt = Instant.now();
            ArchiveHistory history = new ArchiveHistory(); history.id = UUID.randomUUID(); history.organization = document.organization;
            history.document = document; history.action = "ARCHIVED"; history.reason = "Retention policy"; history.persist();
            audit.record(document.organization, null, "Retention service", "DOCUMENT_ARCHIVED", "DOCUMENT", document.id, document.name, "SUCCESS");
            archived++;
        }
        return archived;
    }
}
