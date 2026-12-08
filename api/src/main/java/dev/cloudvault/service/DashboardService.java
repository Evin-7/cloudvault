package dev.cloudvault.service;

import dev.cloudvault.dto.DashboardView;
import dev.cloudvault.dto.DocumentView;
import dev.cloudvault.entity.DocumentStatus;
import dev.cloudvault.entity.StoredDocument;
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
        Object[] stats = (Object[]) entityManager.createNativeQuery("""
                select
                  count(*) filter (where status <> 'TRASHED'),
                  count(*) filter (where status = 'ACTIVE'),
                  count(*) filter (where status = 'ARCHIVED'),
                  coalesce((select sum(size_bytes) from document_versions where organization_id = :org), 0),
                  coalesce((select storage_limit_bytes from application_settings where organization_id = :org), 1073741824),
                  (select count(*) from users where organization_id = :org and active = true)
                from documents
                where organization_id = :org
                """).setParameter("org", organizationId).getSingleResult();
        long total = ((Number) stats[0]).longValue();
        long active = ((Number) stats[1]).longValue();
        long archived = ((Number) stats[2]).longValue();
        long used = ((Number) stats[3]).longValue();
        long storageLimit = ((Number) stats[4]).longValue();
        long users = ((Number) stats[5]).longValue();
        List<DocumentView> recent = StoredDocument.<StoredDocument>find("organization.id = ?1 and status = ?2 order by coalesce(lastAccessedAt, createdAt) desc", organizationId, DocumentStatus.ACTIVE.name())
                .page(0, 5).list().stream().map(DocumentView::from).toList();
        @SuppressWarnings("unchecked") List<Object[]> monthlyRows = entityManager.createNativeQuery("select to_char(date_trunc('month', created_at), 'YYYY-MM') as year_month, to_char(date_trunc('month', created_at), 'Mon') as month, count(*) from documents where organization_id = :org and status <> 'TRASHED' and created_at >= date_trunc('month', current_date) - interval '" + (window - 1) + " months' group by date_trunc('month', created_at) order by date_trunc('month', created_at)")
                .setParameter("org", organizationId).getResultList();
        List<DashboardView.MonthlyUploads> monthly = monthlyRows.stream().map(row -> new DashboardView.MonthlyUploads((String) row[0], ((String) row[1]).trim(), ((Number) row[2]).longValue())).toList();
        @SuppressWarnings("unchecked") List<Object[]> categories = entityManager.createNativeQuery("select category, count(*) from documents where organization_id = :org and status <> 'TRASHED' group by category order by count(*) desc limit 5")
                .setParameter("org", organizationId).getResultList();
        List<DashboardView.CategoryCount> counts = categories.stream().map(row -> new DashboardView.CategoryCount((String) row[0], ((Number) row[1]).longValue())).toList();
        @SuppressWarnings("unchecked") List<Object[]> fileTypes = entityManager.createNativeQuery("select content_type, count(*) from documents where organization_id = :org and status <> 'TRASHED' group by content_type order by count(*) desc limit 6")
                .setParameter("org", organizationId).getResultList();
        List<DashboardView.FileTypeCount> types = fileTypes.stream().map(row -> new DashboardView.FileTypeCount((String) row[0], ((Number) row[1]).longValue())).toList();
        return new DashboardView(total, active, archived, used, storageLimit, users, recent, monthly, counts, types);
    }
}
