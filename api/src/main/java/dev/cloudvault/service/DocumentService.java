package dev.cloudvault.service;

import dev.cloudvault.dto.DocumentView;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.VersionView;
import dev.cloudvault.entity.ArchiveHistory;
import dev.cloudvault.entity.Category;
import dev.cloudvault.entity.DocumentStatus;
import dev.cloudvault.entity.DocumentVersion;
import dev.cloudvault.entity.FolderEntity;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.RetentionPolicy;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.entity.SapImportRecord;
import dev.cloudvault.entity.SapSyncRun;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.entity.UserNotification;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.repository.DeletionQueueItem;
import dev.cloudvault.repository.DocumentRepository;
import dev.cloudvault.storage.UploadMetadata;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class DocumentService {
    @Inject DocumentRepository documents;
    @Inject EntityManager entityManager;
    @Inject AuditService audit;

    @Transactional
    public DocumentView saveUpload(UUID documentId, Organization organization, UserAccount owner, UploadMetadata file,
                                   UUID folderId, String description, String category, List<String> tags, String objectKey) {
        ensureStorageCapacity(organization.id, file.size());
        if (documents.find("organization.id = ?1 and sha256 = ?2 and status <> ?3", organization.id, file.sha256(), DocumentStatus.TRASHED.name()).firstResult() != null) {
            throw new ApiException(Response.Status.CONFLICT, "This file already exists in the workspace");
        }
        StoredDocument document = new StoredDocument(); document.id = documentId; document.organization = organization;
        document.owner = owner; document.name = file.fileName(); document.description = cleanDescription(description);
        document.contentType = file.contentType(); document.sizeBytes = file.size(); document.sha256 = file.sha256();
        document.objectKey = objectKey; document.status = DocumentStatus.ACTIVE.name(); document.category = categoryFor(organization.id, category);
        document.folder = folderFor(organization.id, folderId); document.createdAt = Instant.now(); document.updatedAt = document.createdAt;
        document.tags = normalizeTags(tags); document.retentionUntil = retentionDate(organization.id, document.category, document.createdAt);
        document.persist();
        DocumentVersion version = new DocumentVersion(); version.id = UUID.randomUUID(); version.organization = organization;
        version.document = document; version.versionNumber = 1; version.objectKey = objectKey;
        version.name = file.fileName(); version.contentType = file.contentType();
        version.sizeBytes = file.size(); version.sha256 = file.sha256(); version.createdBy = owner; version.persist();
        audit.record(organization, owner, owner.fullName, "DOCUMENT_UPLOAD", "DOCUMENT", document.id, document.name, "SUCCESS");
        notify(owner, "Upload complete", document.name + " is ready in your workspace.", "UPLOAD");
        return DocumentView.from(document);
    }

    @Transactional
    public DocumentView saveSapImport(UUID documentId, Organization organization, UserAccount owner, UploadMetadata file,
                                      String description, String objectKey, UUID sapImportId, UUID syncRunId, String displayName) {
        ensureStorageCapacity(organization.id, file.size());
        SapImportRecord source = SapImportRecord.find("id = ?1 and organizationId = ?2", sapImportId, organization.id).firstResult();
        if (source == null || !"IMPORTING".equals(source.status)) {
            throw new ApiException(Response.Status.CONFLICT, "This SAP import is no longer available. Refresh and retry.");
        }
        Instant now = Instant.now();
        StoredDocument document = new StoredDocument(); document.id = documentId; document.organization = organization;
        document.owner = owner; document.name = file.fileName(); document.description = cleanDescription(description);
        document.contentType = file.contentType(); document.sizeBytes = file.size(); document.sha256 = file.sha256();
        document.objectKey = objectKey; document.status = DocumentStatus.ACTIVE.name(); document.category = categoryFor(organization.id, "General");
        document.folder = null; document.createdAt = now; document.updatedAt = now;
        document.tags = normalizeTags(List.of("sap", source.documentType.toLowerCase(java.util.Locale.ROOT)));
        document.retentionUntil = retentionDate(organization.id, document.category, now); document.persist();
        DocumentVersion version = new DocumentVersion(); version.id = UUID.randomUUID(); version.organization = organization;
        version.document = document; version.versionNumber = 1; version.objectKey = objectKey; version.name = file.fileName();
        version.contentType = file.contentType(); version.sizeBytes = file.size(); version.sha256 = file.sha256(); version.createdBy = owner; version.persist();
        source.document = document; source.status = "IMPORTED"; source.lastSyncedAt = now; source.lastError = null;
        SapSyncRun run = SapSyncRun.find("id = ?1 and organizationId = ?2", syncRunId, organization.id).firstResult();
        if (run == null || !"RUNNING".equals(run.status)) {
            throw new ApiException(Response.Status.CONFLICT, "The SAP synchronization record is no longer available. Refresh and retry.");
        }
        run.status = "IMPORTED"; run.cloudvaultDocument = document; run.displayName = displayName;
        run.completedAt = now; run.errorMessage = null;
        audit.record(organization, owner, owner.fullName, "DOCUMENT_IMPORTED_FROM_SAP", "DOCUMENT", document.id, document.name, "SUCCESS");
        audit.record(organization, owner, owner.fullName, "SAP_DOCUMENT_IMPORT_COMPLETED", "SAP_IMPORT", source.id, source.externalId, "SUCCESS");
        notify(owner, "SAP import complete", document.name + " is ready in your workspace.", "SAP_IMPORT");
        return DocumentView.from(document);
    }

    @Transactional
    public DocumentView get(UUID organizationId, UUID documentId) {
        return DocumentView.from(requireDocument(organizationId, documentId));
    }

    @Transactional
    public StoredDocument markAccessed(UUID organizationId, UserAccount actor, UUID documentId, String action) {
        StoredDocument document = requireDocument(organizationId, documentId);
        if (DocumentStatus.TRASHED.name().equals(document.status)) throw new ApiException(Response.Status.NOT_FOUND, "Document not found");
        document.lastAccessedAt = Instant.now();
        audit.record(document.organization, actor, actor.fullName, action, "DOCUMENT", document.id, document.name, "SUCCESS");
        return document;
    }

    @Transactional
    public PageResponse<DocumentView> list(UUID organizationId, String collection, String search, String category,
                                          String fileType, String status, UUID folderId, String createdAfter,
                                          String createdBefore, String sortBy, String sortDirection, int page, int size) {
        StringBuilder where = new StringBuilder("d.organization_id = :org");
        Map<String, Object> params = new HashMap<>(); params.put("org", organizationId);
        if ("archive".equals(collection)) where.append(" and d.status = 'ARCHIVED'");
        else if ("trash".equals(collection)) where.append(" and d.status = 'TRASHED'");
        else if ("favorites".equals(collection)) where.append(" and d.status = 'ACTIVE' and d.starred = true");
        else if ("recent".equals(collection)) where.append(" and d.status = 'ACTIVE'");
        else if (status != null && !status.isBlank()) { where.append(" and d.status = :status"); params.put("status", status); }
        else where.append(" and d.status = 'ACTIVE'");
        if (search != null && !search.isBlank()) {
            where.append(" and (d.search_vector @@ plainto_tsquery('simple', :search) or exists (select 1 from document_tags t where t.document_id=d.id and lower(t.tag) like :tagSearch))");
            params.put("search", search.trim()); params.put("tagSearch", "%" + search.trim().toLowerCase(java.util.Locale.ROOT) + "%");
        }
        if (category != null && !category.isBlank()) { where.append(" and d.category = :category"); params.put("category", category); }
        if (fileType != null && !fileType.isBlank()) { where.append(" and d.content_type like :fileType"); params.put("fileType", fileType + "%"); }
        if (folderId != null) { where.append(" and d.folder_id = :folder"); params.put("folder", folderId); }
        if (createdAfter != null && !createdAfter.isBlank()) { where.append(" and d.created_at >= cast(:createdAfter as timestamptz)"); params.put("createdAfter", createdAfter); }
        if (createdBefore != null && !createdBefore.isBlank()) { where.append(" and d.created_at < cast(:createdBefore as timestamptz)"); params.put("createdBefore", createdBefore); }
        String sortColumn = switch (sortBy == null ? "" : sortBy) { case "name" -> "d.name"; case "size" -> "d.size_bytes"; default -> "d.created_at"; };
        String direction = "asc".equalsIgnoreCase(sortDirection) ? "ASC" : "DESC";
        String order = "recent".equals(collection) ? "coalesce(d.last_accessed_at,d.created_at) DESC" : sortColumn + " " + direction;
        String query = " from documents d where " + where;
        Number count = (Number) apply(entityManager.createNativeQuery("select count(*)" + query), params).getSingleResult();
        @SuppressWarnings("unchecked") List<StoredDocument> results = apply(entityManager.createNativeQuery("select d.*" + query + " order by " + order, StoredDocument.class), params)
                .setFirstResult(page * size).setMaxResults(size).getResultList();
        return new PageResponse<>(results.stream().map(DocumentView::from).toList(), count.longValue(), page, size);
    }

    @Transactional
    public DocumentView update(UUID organizationId, UserAccount actor, UUID id, UpdateDocument request) {
        StoredDocument document = requireDocument(organizationId, id);
        if (request.name() != null) document.name = sanitizeDocumentName(request.name());
        if (request.description() != null) document.description = cleanDescription(request.description());
        if (request.category() != null) document.category = categoryFor(organizationId, request.category());
        if (request.folderId() != null) document.folder = folderFor(organizationId, request.folderId());
        else if (Boolean.TRUE.equals(request.clearFolder())) document.folder = null;
        if (request.tags() != null) document.tags = normalizeTags(request.tags());
        document.updatedAt = Instant.now();
        audit.record(document.organization, actor, actor.fullName, "DOCUMENT_UPDATED", "DOCUMENT", document.id, document.name, "SUCCESS");
        return DocumentView.from(document);
    }

    @Transactional
    public DocumentView transition(UUID organizationId, UserAccount actor, UUID id, String action, String reason) {
        StoredDocument document = requireDocument(organizationId, id);
        String next;
        if ("archive".equals(action) && DocumentStatus.ACTIVE.name().equals(document.status)) next = DocumentStatus.ARCHIVED.name();
        else if ("restore".equals(action) && DocumentStatus.ARCHIVED.name().equals(document.status)) next = DocumentStatus.ACTIVE.name();
        else if ("trash".equals(action) && !DocumentStatus.TRASHED.name().equals(document.status)) {
            if (document.legalHold) throw new ApiException(Response.Status.CONFLICT, "This document is under legal hold and cannot be moved to trash");
            next = DocumentStatus.TRASHED.name(); document.trashedAt = Instant.now();
        }
        else if ("restore-trash".equals(action) && DocumentStatus.TRASHED.name().equals(document.status)) { next = DocumentStatus.ACTIVE.name(); document.trashedAt = null; }
        else throw new ApiException(Response.Status.CONFLICT, "This document cannot be changed from its current state");
        String oldStatus = document.status; document.status = next; document.updatedAt = Instant.now();
        if (!oldStatus.equals(next) && ("ARCHIVED".equals(next) || "ACTIVE".equals(next) && "ARCHIVED".equals(oldStatus))) {
            ArchiveHistory history = new ArchiveHistory(); history.id = UUID.randomUUID(); history.organization = document.organization;
            history.document = document; history.actor = actor; history.action = "ARCHIVED".equals(next) ? "ARCHIVED" : "RESTORED";
            history.reason = reason == null ? "Manual lifecycle action" : reason.substring(0, Math.min(reason.length(), 240)); history.persist();
        }
        String event = switch (action) { case "archive" -> "DOCUMENT_ARCHIVED"; case "restore" -> "DOCUMENT_RESTORED"; case "trash" -> "DOCUMENT_TRASHED"; default -> "DOCUMENT_RESTORED_FROM_TRASH"; };
        audit.record(document.organization, actor, actor.fullName, event, "DOCUMENT", document.id, document.name, "SUCCESS");
        notify(actor, "Document updated", document.name + ("ARCHIVED".equals(next) ? " was archived." : " was restored."), "LIFECYCLE");
        return DocumentView.from(document);
    }

    @Transactional
    public DocumentView setLegalHold(UUID organizationId, UserAccount actor, UUID id, boolean held) {
        StoredDocument document = requireDocument(organizationId, id); document.legalHold = held; document.updatedAt = Instant.now();
        audit.record(document.organization, actor, actor.fullName, held ? "LEGAL_HOLD_APPLIED" : "LEGAL_HOLD_RELEASED", "DOCUMENT", document.id, document.name, "SUCCESS");
        return DocumentView.from(document);
    }

    @Transactional
    public DocumentView toggleFavorite(UUID organizationId, UserAccount actor, UUID id, boolean favorite) {
        StoredDocument document = requireDocument(organizationId, id); document.starred = favorite; document.updatedAt = Instant.now();
        audit.record(document.organization, actor, actor.fullName, favorite ? "DOCUMENT_FAVORITED" : "DOCUMENT_UNFAVORITED", "DOCUMENT", document.id, document.name, "SUCCESS");
        return DocumentView.from(document);
    }

    @Transactional
    public List<VersionView> versions(UUID organizationId, UUID id) {
        StoredDocument document = requireDocument(organizationId, id);
        return DocumentVersion.<DocumentVersion>find("document.id = ?1 and organization.id = ?2 order by versionNumber desc", document.id, organizationId).list().stream().map(VersionView::from).toList();
    }

    @Transactional
    public VersionContent versionContent(UUID organizationId, UserAccount actor, UUID id, int versionNumber) {
        StoredDocument document = requireDocument(organizationId, id);
        DocumentVersion version = DocumentVersion.find("document.id = ?1 and organization.id = ?2 and versionNumber = ?3", id, organizationId, versionNumber).firstResult();
        if (version == null) throw new ApiException(Response.Status.NOT_FOUND, "Document version not found");
        audit.record(document.organization, actor, actor.fullName, "DOCUMENT_VERSION_DOWNLOADED", "DOCUMENT", id, document.name + " v" + versionNumber, "SUCCESS");
        return new VersionContent(version.objectKey, version.name, version.contentType);
    }

    @Transactional
    public String versionObjectKey(UUID organizationId, UUID id, int versionNumber) {
        requireDocument(organizationId, id);
        DocumentVersion version = DocumentVersion.find("document.id = ?1 and organization.id = ?2 and versionNumber = ?3", id, organizationId, versionNumber).firstResult();
        if (version == null) throw new ApiException(Response.Status.NOT_FOUND, "Document version not found");
        return version.objectKey;
    }

    @Transactional
    public String objectKey(UUID organizationId, UUID id) {
        StoredDocument document = requireDocument(organizationId, id);
        if (DocumentStatus.TRASHED.name().equals(document.status)) throw new ApiException(Response.Status.NOT_FOUND, "Document not found");
        return document.objectKey;
    }

    @Transactional
    public DocumentView restoreVersion(UUID organizationId, UserAccount actor, UUID id, int versionNumber, String newObjectKey) {
        StoredDocument document = requireDocument(organizationId, id);
        if (DocumentStatus.TRASHED.name().equals(document.status)) throw new ApiException(Response.Status.CONFLICT, "Restore this document before restoring a version");
        DocumentVersion source = DocumentVersion.find("document.id = ?1 and organization.id = ?2 and versionNumber = ?3", id, organizationId, versionNumber).firstResult();
        if (source == null) throw new ApiException(Response.Status.NOT_FOUND, "Document version not found");
        ensureStorageCapacity(organizationId, source.sizeBytes);
        int number = document.versionNumber + 1;
        DocumentVersion restored = new DocumentVersion(); restored.id = UUID.randomUUID(); restored.organization = document.organization; restored.document = document;
        restored.versionNumber = number; restored.objectKey = newObjectKey; restored.name = source.name; restored.contentType = source.contentType; restored.sizeBytes = source.sizeBytes; restored.sha256 = source.sha256; restored.createdBy = actor; restored.persist();
        document.objectKey = newObjectKey; document.name = source.name; document.contentType = source.contentType; document.sha256 = source.sha256; document.sizeBytes = source.sizeBytes; document.versionNumber = number;
        document.updatedAt = Instant.now();
        audit.record(document.organization, actor, actor.fullName, "DOCUMENT_VERSION_RESTORED", "DOCUMENT", document.id, document.name, "SUCCESS");
        return DocumentView.from(document);
    }

    @Transactional
    public DocumentView copy(UUID organizationId, UserAccount actor, UUID id, UUID folderId, String requestedName, String objectKey) {
        StoredDocument source = requireDocument(organizationId, id);
        if (DocumentStatus.TRASHED.name().equals(source.status)) throw new ApiException(Response.Status.CONFLICT, "Restore the document before copying it");
        ensureStorageCapacity(organizationId, source.sizeBytes);
        StoredDocument copy = new StoredDocument(); copy.id = UUID.randomUUID(); copy.organization = source.organization; copy.owner = actor;
        copy.name = requestedName == null || requestedName.isBlank() ? "Copy of " + source.name : sanitizeDocumentName(requestedName);
        copy.description = source.description; copy.contentType = source.contentType; copy.sizeBytes = source.sizeBytes; copy.sha256 = source.sha256;
        copy.objectKey = objectKey; copy.status = DocumentStatus.ACTIVE.name(); copy.category = source.category;
        copy.folder = folderFor(organizationId, folderId); copy.legalHold = false; copy.starred = false; copy.createdAt = Instant.now(); copy.updatedAt = copy.createdAt;
        copy.tags = normalizeTags(new ArrayList<>(source.tags)); copy.retentionUntil = retentionDate(organizationId, copy.category, copy.createdAt); copy.persist();
        DocumentVersion first = new DocumentVersion(); first.id = UUID.randomUUID(); first.organization = copy.organization; first.document = copy;
        first.versionNumber = 1; first.objectKey = objectKey; first.sizeBytes = copy.sizeBytes; first.sha256 = copy.sha256;
        first.createdBy = actor; first.name = copy.name; first.contentType = copy.contentType; first.persist();
        audit.record(copy.organization, actor, actor.fullName, "DOCUMENT_COPIED", "DOCUMENT", copy.id, copy.name, "SUCCESS");
        notify(actor, "Document copied", copy.name + " is ready in your workspace.", "COPY");
        return DocumentView.from(copy);
    }

    @Transactional
    public DocumentView addVersion(UUID organizationId, UserAccount actor, UUID id, UploadMetadata file, String newObjectKey) {
        StoredDocument document = requireDocument(organizationId, id);
        if (DocumentStatus.TRASHED.name().equals(document.status)) throw new ApiException(Response.Status.CONFLICT, "Restore this document before adding a version");
        if (document.sha256.equals(file.sha256())) throw new ApiException(Response.Status.CONFLICT, "This version is identical to the current file");
        ensureStorageCapacity(organizationId, file.size());
        int number = document.versionNumber + 1;
        DocumentVersion version = new DocumentVersion(); version.id = UUID.randomUUID(); version.organization = document.organization; version.document = document;
        version.versionNumber = number; version.objectKey = newObjectKey; version.sizeBytes = file.size(); version.sha256 = file.sha256();
        version.createdBy = actor; version.name = file.fileName(); version.contentType = file.contentType(); version.persist();
        document.objectKey = newObjectKey; document.sha256 = file.sha256(); document.sizeBytes = file.size(); document.contentType = file.contentType();
        document.name = file.fileName(); document.versionNumber = number; document.updatedAt = Instant.now();
        audit.record(document.organization, actor, actor.fullName, "DOCUMENT_VERSION_ADDED", "DOCUMENT", document.id, document.name, "SUCCESS");
        return DocumentView.from(document);
    }

    @Transactional
    public List<String> queuePermanentDeletion(UUID organizationId, UserAccount actor, UUID id) {
        StoredDocument document = requireDocument(organizationId, id);
        return queuePermanentDeletion(document, organizationId, actor);
    }

    @Transactional
    public TrashClearResult clearTrash(UUID organizationId, UserAccount actor) {
        long retainedOnLegalHold = StoredDocument.count(
                "organization.id = ?1 and status = ?2 and legalHold = true",
                organizationId, DocumentStatus.TRASHED.name());
        List<StoredDocument> eligible = StoredDocument.find(
                "organization.id = ?1 and status = ?2 and legalHold = false order by createdAt, id",
                organizationId, DocumentStatus.TRASHED.name()).list();
        for (StoredDocument document : eligible) queuePermanentDeletion(document, organizationId, actor);
        return new TrashClearResult(eligible.size(), retainedOnLegalHold);
    }

    private List<String> queuePermanentDeletion(StoredDocument document, UUID organizationId, UserAccount actor) {
        if (!DocumentStatus.TRASHED.name().equals(document.status)) throw new ApiException(Response.Status.CONFLICT, "Move the document to trash before permanently deleting it");
        if (document.legalHold) throw new ApiException(Response.Status.CONFLICT, "A document under legal hold cannot be permanently deleted");
        List<String> keys = new ArrayList<>(); keys.add(document.objectKey);
        List<DocumentVersion> versions = DocumentVersion.find("document.id = ?1 and organization.id = ?2", document.id, organizationId).list();
        versions.forEach(version -> { if (!keys.contains(version.objectKey)) keys.add(version.objectKey); });
        for (String key : keys) {
            if (DeletionQueueItem.find("objectKey", key).firstResult() == null) { DeletionQueueItem queue = new DeletionQueueItem(); queue.id = UUID.randomUUID(); queue.objectKey = key; queue.persist(); }
        }
        ArchiveHistory.<ArchiveHistory>find("document.id = ?1", document.id).list().forEach(ArchiveHistory::delete);
        versions.forEach(DocumentVersion::delete);
        audit.record(document.organization, actor, actor.fullName, "DOCUMENT_PERMANENTLY_DELETED", "DOCUMENT", document.id, document.name, "SUCCESS");
        entityManager.flush();
        document.delete();
        return keys;
    }

    public record TrashClearResult(long permanentlyDeleted, long retainedOnLegalHold) {}

    @Transactional
    public List<StoredDocument> forRetention(UUID organizationId, String category, LocalDate cutoff) {
        return StoredDocument.find("organization.id = ?1 and category = ?2 and status = ?3 and legalHold = false and createdAt <= ?4", organizationId, category, DocumentStatus.ACTIVE.name(), cutoff.atStartOfDay(java.time.ZoneId.systemDefault()).toInstant()).list();
    }

    @Transactional
    public void archiveForRetention(StoredDocument document) {
        if (!DocumentStatus.ACTIVE.name().equals(document.status) || document.legalHold) return;
        document.status = DocumentStatus.ARCHIVED.name(); document.updatedAt = Instant.now();
        ArchiveHistory history = new ArchiveHistory(); history.id = UUID.randomUUID(); history.organization = document.organization; history.document = document; history.action = "ARCHIVED"; history.reason = "Retention policy"; history.persist();
        audit.record(document.organization, null, "Retention service", "DOCUMENT_ARCHIVED", "DOCUMENT", document.id, document.name, "SUCCESS");
    }

    private StoredDocument requireDocument(UUID organizationId, UUID id) {
        StoredDocument document = documents.findInOrganization(id, organizationId);
        if (document == null) throw new ApiException(Response.Status.NOT_FOUND, "Document not found");
        return document;
    }

    private FolderEntity folderFor(UUID organizationId, UUID folderId) {
        if (folderId == null) return null;
        FolderEntity folder = FolderEntity.find("id = ?1 and organization.id = ?2", folderId, organizationId).firstResult();
        if (folder == null) throw new ApiException(Response.Status.NOT_FOUND, "Folder not found", Map.of("folderId", "Choose a folder in this workspace."));
        return folder;
    }

    private void ensureStorageCapacity(UUID organizationId, long additionalBytes) {
        @SuppressWarnings("unchecked") List<Number> limits = entityManager.createNativeQuery("select storage_limit_bytes from application_settings where organization_id = :org for update")
                .setParameter("org", organizationId).getResultList();
        long limit = limits.isEmpty() ? 1_073_741_824L : limits.getFirst().longValue();
        Number used = (Number) entityManager.createNativeQuery("select coalesce(sum(size_bytes), 0) from document_versions where organization_id = :org")
                .setParameter("org", organizationId).getSingleResult();
        if (additionalBytes > limit - used.longValue()) throw new ApiException(Response.Status.CONFLICT, "This upload would exceed the workspace storage limit");
    }

    private static String categoryFor(UUID organizationId, String value) {
        String category = value == null || value.isBlank() ? "General" : value.trim();
        if (category.length() > 80 || Category.find("organization.id = ?1 and name = ?2", organizationId, category).firstResult() == null) {
            throw new ApiException(Response.Status.BAD_REQUEST, "Choose a category in this workspace", Map.of("category", "Choose a category in this workspace."));
        }
        return category;
    }

    private static LocalDate retentionDate(UUID organizationId, String category, Instant createdAt) {
        RetentionPolicy policy = RetentionPolicy.find("organization.id = ?1 and category = ?2 and enabled = true", organizationId, category).firstResult();
        return policy == null ? null : createdAt.atZone(java.time.ZoneOffset.UTC).toLocalDate().plusDays(policy.retentionDays);
    }

    private static String cleanDescription(String value) {
        if (value == null) return null;
        String clean = value.strip();
        if (clean.length() > 2000) throw new ApiException(Response.Status.BAD_REQUEST, "Description must be 2,000 characters or fewer.", Map.of("description", "Use 2,000 characters or fewer."));
        return clean;
    }
    private static String sanitizeDocumentName(String value) {
        if (value == null || value.isBlank()) throw new ApiException(Response.Status.BAD_REQUEST, "Document name is required", Map.of("name", "Enter a document name."));
        String clean = value.replaceAll("[\\p{Cntrl}/\\\\]", "").strip();
        if (clean.isBlank() || clean.equals(".") || clean.equals("..")) throw new ApiException(Response.Status.BAD_REQUEST, "Document name is invalid", Map.of("name", "Enter a valid document name."));
        if (clean.length() > 240) throw new ApiException(Response.Status.BAD_REQUEST, "Document names must be 240 characters or fewer.", Map.of("name", "Use 240 characters or fewer."));
        return clean;
    }
    private static Set<String> normalizeTags(List<String> values) {
        if (values == null) return new java.util.LinkedHashSet<>();
        if (values.size() > 20) throw new ApiException(Response.Status.BAD_REQUEST, "A document can have no more than 20 tags.", Map.of("tags", "Use 20 tags or fewer."));
        java.util.LinkedHashSet<String> tags = new java.util.LinkedHashSet<>();
        for (String value : values) {
            if (value == null || value.isBlank()) throw new ApiException(Response.Status.BAD_REQUEST, "Tags cannot be blank.", Map.of("tags", "Remove blank tags."));
            String tag = value.strip().toLowerCase(java.util.Locale.ROOT);
            if (tag.length() > 50) throw new ApiException(Response.Status.BAD_REQUEST, "Tags must be 50 characters or fewer.", Map.of("tags", "Use 50 characters or fewer per tag."));
            tags.add(tag);
        }
        return tags;
    }
    private static jakarta.persistence.Query apply(jakarta.persistence.Query query, Map<String, Object> parameters) { parameters.forEach(query::setParameter); return query; }
    private static void notify(UserAccount user, String title, String body, String type) {
        UserNotification notification = new UserNotification(); notification.id = UUID.randomUUID(); notification.organization = user.organization; notification.user = user;
        notification.title = title; notification.body = body; notification.type = type; notification.persist();
    }

    public record UpdateDocument(
            @Size(max = 240) String name,
            @Size(max = 2000) String description,
            @Size(max = 80) String category,
            UUID folderId,
            @Size(max = 20) List<@NotBlank @Size(max = 50) String> tags,
            Boolean clearFolder) {}
    public record VersionContent(String objectKey, String name, String contentType) {}
}
