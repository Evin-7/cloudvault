package dev.cloudvault.service;

import dev.cloudvault.dto.DashboardView;
import dev.cloudvault.dto.DocumentView;
import dev.cloudvault.entity.DocumentStatus;
import dev.cloudvault.entity.OrganizationSettings;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.entity.UserAccount;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class DashboardService {
    @Inject EntityManager entityManager;
    @Transactional
    public DashboardView snapshot(UUID organizationId, int months) {
        int window = Math.clamp(months, 3, 12);
        long total = StoredDocument.count("organization.id = ?1 and status <> ?2", organizationId, DocumentStatus.TRASHED.name());
        long active = StoredDocument.count("organization.id = ?1 and status = ?2", organizationId, DocumentStatus.ACTIVE.name());
        long archived = StoredDocument.count("organization.id = ?1 and status = ?2", organizationId, DocumentStatus.ARCHIVED.name());
        Number used = (Number) entityManager.createNativeQuery("select coalesce(sum(size_bytes),0) from document_versions where organization_id = :org").setParameter("org", organizationId).getSingleResult();
        OrganizationSettings settings = OrganizationSettings.findById(organizationId);
        long storageLimit = settings == null ? 1_073_741_824L : settings.storageLimitBytes;
        long users = UserAccount.count("organization.id = ?1 and active = true", organizationId);
        List<DocumentView> recent = StoredDocument.<StoredDocument>find("organization.id = ?1 and status = ?2 order by coalesce(lastAccessedAt, createdAt) desc", organizationId, DocumentStatus.ACTIVE.name())
                .page(0, 5).list().stream().map(DocumentView::from).toList();
        @SuppressWarnings("unchecked") List<Object[]> monthlyRows = entityManager.createNativeQuery("select to_char(date_trunc('month', created_at), 'Mon') as month, count(*) from documents where organization_id = :org and created_at >= date_trunc('month', current_date) - interval '" + (window - 1) + " months' group by date_trunc('month', created_at) order by date_trunc('month', created_at)")
                .setParameter("org", organizationId).getResultList();
        List<DashboardView.MonthlyUploads> monthly = monthlyRows.stream().map(row -> new DashboardView.MonthlyUploads((String) row[0], ((Number) row[1]).longValue())).toList();
        @SuppressWarnings("unchecked") List<Object[]> categories = entityManager.createNativeQuery("select category, count(*) from documents where organization_id = :org and status <> 'TRASHED' group by category order by count(*) desc limit 5")
                .setParameter("org", organizationId).getResultList();
        List<DashboardView.CategoryCount> counts = categories.stream().map(row -> new DashboardView.CategoryCount((String) row[0], ((Number) row[1]).longValue())).toList();
        @SuppressWarnings("unchecked") List<Object[]> fileTypes = entityManager.createNativeQuery("select content_type, count(*) from documents where organization_id = :org and status <> 'TRASHED' group by content_type order by count(*) desc limit 6")
                .setParameter("org", organizationId).getResultList();
        List<DashboardView.FileTypeCount> types = fileTypes.stream().map(row -> new DashboardView.FileTypeCount((String) row[0], ((Number) row[1]).longValue())).toList();
        return new DashboardView(total, active, archived, used.longValue(), storageLimit, users, recent, monthly, counts, types);
    }
}
