package dev.cloudvault.service;

import dev.cloudvault.dto.WorkspaceSummaryView;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import java.util.UUID;

@ApplicationScoped
public class WorkspaceSummaryService {
    @Inject EntityManager entityManager;

    @Transactional
    public WorkspaceSummaryView get(UUID organizationId) {
        Object[] summary = (Object[]) entityManager.createNativeQuery("""
                select
                  coalesce((select sum(v.size_bytes) from document_versions v where v.organization_id = :org), 0),
                  coalesce((select s.storage_limit_bytes from application_settings s where s.organization_id = :org), 1073741824),
                  (select count(*) from documents d where d.organization_id = :org and d.status = 'TRASHED'),
                  coalesce((select s.theme from application_settings s where s.organization_id = :org), 'LIGHT')
                """)
                .setParameter("org", organizationId)
                .getSingleResult();

        return new WorkspaceSummaryView(
                ((Number) summary[0]).longValue(),
                ((Number) summary[1]).longValue(),
                ((Number) summary[2]).longValue(),
                (String) summary[3]);
    }
}
