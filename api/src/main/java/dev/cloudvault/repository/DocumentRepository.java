package dev.cloudvault.repository;

import dev.cloudvault.entity.StoredDocument;
import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class DocumentRepository implements PanacheRepositoryBase<StoredDocument, UUID> {
    public StoredDocument findInOrganization(UUID id, UUID organizationId) {
        return find("id = ?1 and organization.id = ?2", id, organizationId).firstResult();
    }
}
