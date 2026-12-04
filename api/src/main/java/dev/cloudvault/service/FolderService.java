package dev.cloudvault.service;

import dev.cloudvault.dto.FolderView;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.entity.DocumentStatus;
import dev.cloudvault.entity.FolderEntity;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@ApplicationScoped
public class FolderService {
    @Inject AuditService audit;
    @Inject EntityManager entityManager;
    @Transactional
    public PageResponse<FolderView> list(UUID organizationId, int page, int size) {
        long total = FolderEntity.count("organization.id = ?1", organizationId);
        List<FolderEntity> entities = FolderEntity.<FolderEntity>find("organization.id = ?1 order by updatedAt desc", organizationId).page(page, size).list();
        Map<UUID, Long> documentCounts = new HashMap<>();
        if (!entities.isEmpty()) {
            List<UUID> folderIds = entities.stream().map(folder -> folder.id).toList();
            @SuppressWarnings("unchecked") List<Object[]> rows = entityManager.createQuery("""
                    select document.folder.id, count(document.id)
                    from StoredDocument document
                    where document.organization.id = :organizationId
                      and document.folder.id in :folderIds
                      and document.status <> :trashed
                    group by document.folder.id
                    """, Object[].class)
                    .setParameter("organizationId", organizationId)
                    .setParameter("folderIds", folderIds)
                    .setParameter("trashed", DocumentStatus.TRASHED.name())
                    .getResultList();
            for (Object[] row : rows) documentCounts.put((UUID) row[0], ((Number) row[1]).longValue());
        }
        List<FolderView> folders = entities.stream()
                .map(folder -> FolderView.from(folder, documentCounts.getOrDefault(folder.id, 0L))).toList();
        return new PageResponse<>(folders, total, page, size);
    }
    @Transactional
    public FolderView create(Organization organization, UserAccount actor, String name, UUID parentId) {
        String clean = validateName(name);
        FolderEntity parent = parentId == null ? null : FolderEntity.find("id = ?1 and organization.id = ?2", parentId, organization.id).firstResult();
        if (parentId != null && parent == null) throw new ApiException(Response.Status.NOT_FOUND, "Parent folder not found");
        boolean duplicate = parent == null
                ? FolderEntity.find("organization.id = ?1 and parent is null and name = ?2", organization.id, clean).firstResult() != null
                : FolderEntity.find("organization.id = ?1 and parent.id = ?2 and name = ?3", organization.id, parent.id, clean).firstResult() != null;
        if (duplicate) throw duplicateName();
        FolderEntity folder = new FolderEntity(); folder.id = UUID.randomUUID(); folder.organization = organization; folder.parent = parent;
        folder.name = clean; folder.createdBy = actor; folder.createdAt = Instant.now(); folder.updatedAt = folder.createdAt; folder.persist();
        audit.record(organization, actor, actor.fullName, "FOLDER_CREATED", "FOLDER", folder.id, folder.name, "SUCCESS");
        return FolderView.from(folder, 0);
    }
    @Transactional
    public FolderView rename(UUID organizationId, UserAccount actor, UUID id, String name) {
        FolderEntity folder = requireFolder(organizationId, id);
        String clean = validateName(name);
        boolean duplicate = folder.parent == null
                ? FolderEntity.find("organization.id = ?1 and parent is null and name = ?2 and id <> ?3", organizationId, clean, id).firstResult() != null
                : FolderEntity.find("organization.id = ?1 and parent.id = ?2 and name = ?3 and id <> ?4", organizationId, folder.parent.id, clean, id).firstResult() != null;
        if (duplicate) throw duplicateName();
        folder.name = clean; folder.updatedAt = Instant.now();
        audit.record(folder.organization, actor, actor.fullName, "FOLDER_RENAMED", "FOLDER", folder.id, folder.name, "SUCCESS");
        return FolderView.from(folder, StoredDocument.count("organization.id = ?1 and folder.id = ?2 and status <> ?3", organizationId, id, DocumentStatus.TRASHED.name()));
    }
    @Transactional
    public void delete(UUID organizationId, UserAccount actor, UUID id) {
        FolderEntity folder = requireFolder(organizationId, id);
        long docs = StoredDocument.count("organization.id = ?1 and folder.id = ?2", organizationId, id);
        long children = FolderEntity.count("organization.id = ?1 and parent.id = ?2", organizationId, id);
        if (docs > 0 || children > 0) throw new ApiException(Response.Status.CONFLICT, "Move the folder contents and subfolders before deleting it");
        audit.record(folder.organization, actor, actor.fullName, "FOLDER_DELETED", "FOLDER", folder.id, folder.name, "SUCCESS"); folder.delete();
    }
    private FolderEntity requireFolder(UUID organizationId, UUID id) {
        FolderEntity folder = FolderEntity.find("id = ?1 and organization.id = ?2", id, organizationId).firstResult();
        if (folder == null) throw new ApiException(Response.Status.NOT_FOUND, "Folder not found");
        return folder;
    }
    private static String validateName(String value) {
        if (value == null || value.isBlank()) throw new ApiException(Response.Status.BAD_REQUEST, "Folder name is required.", Map.of("name", "Enter a folder name."));
        String name = value.strip().replaceAll("[\\p{Cntrl}/\\\\]", "");
        if (name.isBlank() || name.equals(".") || name.equals("..")) throw new ApiException(Response.Status.BAD_REQUEST, "Folder name is invalid.", Map.of("name", "Enter a valid folder name."));
        if (name.length() > 140) throw new ApiException(Response.Status.BAD_REQUEST, "Folder names must be 140 characters or fewer.", Map.of("name", "Use 140 characters or fewer."));
        return name;
    }

    private static ApiException duplicateName() {
        return new ApiException(Response.Status.CONFLICT, "A folder with that name already exists here.", Map.of("name", "A folder with that name already exists here."));
    }
}
