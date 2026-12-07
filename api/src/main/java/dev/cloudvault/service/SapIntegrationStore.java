package dev.cloudvault.service;

import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.SapConnection;
import dev.cloudvault.entity.SapImportRecord;
import dev.cloudvault.entity.SapSyncRun;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.entity.UserAccount;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import java.time.Instant;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@ApplicationScoped
public class SapIntegrationStore {
    @Inject EntityManager entityManager;
    @Inject AuditService audit;

    public record StoredConnection(String mode, String endpoint, String authType, String ciphertext,
                                   String status, Instant lastTestedAt, String lastError) {}
    public record Reservation(String status, UUID importId, UUID documentId) {}
    public record ImportedDocument(UUID id, String status) {}

    @Transactional
    public StoredConnection connection(UUID organizationId) {
        SapConnection value = SapConnection.find("organizationId", organizationId).firstResult();
        if (value == null) return new StoredConnection(SapIntegrationConfig.DEMO, null, "NONE", null, "READY", null, null);
        return snapshot(value);
    }

    @Transactional
    public SapIntegrationConfig.ConnectionView connectionView(UUID organizationId) {
        StoredConnection value = connection(organizationId);
        boolean configured = SapIntegrationConfig.DEMO.equals(value.mode()) || value.ciphertext() != null;
        return new SapIntegrationConfig.ConnectionView(value.mode(), value.endpoint(), value.authType(), configured,
                value.status(), value.lastTestedAt(), value.lastError());
    }

    @Transactional
    public void saveConnection(UUID organizationId, UserAccount actor, String mode, String endpoint, String authType, String ciphertext) {
        SapConnection value = SapConnection.find("organizationId", organizationId).firstResult();
        if (value == null) { value = new SapConnection(); value.id = UUID.randomUUID(); value.organizationId = organizationId; }
        value.mode = mode; value.endpoint = endpoint; value.authType = authType; value.credentialsCiphertext = ciphertext;
        value.connectionStatus = SapIntegrationConfig.DEMO.equals(mode) ? "READY" : "NOT_TESTED";
        value.lastTestedAt = null; value.lastError = null; value.updatedAt = Instant.now(); value.persist();
        audit.record(actor.organization, actor, actor.fullName, "SAP_CONNECTION_UPDATED", "SAP_INTEGRATION", value.id, mode, "SUCCESS");
    }

    @Transactional
    public void updateConnectionTest(UUID organizationId, UserAccount actor, boolean success, String safeError) {
        SapConnection value = SapConnection.find("organizationId", organizationId).firstResult();
        if (value != null) {
            value.connectionStatus = success ? "CONNECTED" : "FAILED"; value.lastTestedAt = Instant.now();
            value.lastError = success ? null : safeError; value.updatedAt = Instant.now();
        }
        audit.record(actor.organization, actor, actor.fullName, "SAP_CONNECTION_TESTED", "SAP_INTEGRATION",
                value == null ? null : value.id, value == null ? "DEMO" : value.mode, success ? "SUCCESS" : "FAILED");
    }

    @Transactional
    public SapSyncRun beginRun(UUID organizationId, UserAccount actor, String type, String externalId, String displayName) {
        SapSyncRun run = new SapSyncRun(); run.id = UUID.randomUUID(); run.organizationId = organizationId; run.actor = actor;
        run.documentType = type; run.externalId = externalId; run.displayName = displayName; run.status = "RUNNING";
        run.startedAt = Instant.now(); run.persist(); return run;
    }

    @Transactional
    public Reservation reserve(UUID organizationId, String type, String externalId) {
        SapImportRecord record = SapImportRecord.find("organizationId = ?1 and documentType = ?2 and externalId = ?3", organizationId, type, externalId).firstResult();
        if (record != null) {
            entityManager.lock(record, LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(record);
            if ("IMPORTED".equals(record.status) && record.document != null) return new Reservation("IMPORTED", record.id, record.document.id);
            if ("IMPORTED".equals(record.status)) record.status = "FAILED";
            if ("IMPORTING".equals(record.status)) {
                Instant retryAfter = Instant.now().minus(Duration.ofMinutes(10));
                if (record.lastSyncedAt == null || record.lastSyncedAt.isAfter(retryAfter)) {
                    return new Reservation("IMPORTING", record.id, record.document == null ? null : record.document.id);
                }
                List<SapSyncRun> staleRuns = SapSyncRun.find(
                        "organizationId = ?1 and documentType = ?2 and externalId = ?3 and status = 'RUNNING' and startedAt < ?4",
                        organizationId, type, externalId, retryAfter).list();
                for (SapSyncRun run : staleRuns) {
                    run.status = "FAILED"; run.completedAt = Instant.now();
                    run.errorMessage = "The previous import did not finish and can be retried.";
                }
                record.status = "FAILED";
                record.lastError = "The previous import did not finish and can be retried.";
            }
            record.status = "IMPORTING"; record.lastError = null; record.lastSyncedAt = Instant.now();
            return new Reservation("RESERVED", record.id, null);
        }
        record = new SapImportRecord(); record.id = UUID.randomUUID(); record.organizationId = organizationId;
        record.documentType = type; record.externalId = externalId; record.status = "IMPORTING"; record.firstImportedAt = Instant.now(); record.lastSyncedAt = Instant.now();
        record.persist(); entityManager.flush(); return new Reservation("RESERVED", record.id, null);
    }

    @Transactional
    public Reservation findReservation(UUID organizationId, String type, String externalId) {
        SapImportRecord record = SapImportRecord.find("organizationId = ?1 and documentType = ?2 and externalId = ?3", organizationId, type, externalId).firstResult();
        return record == null ? null : new Reservation(record.status, record.id, record.document == null ? null : record.document.id);
    }

    @Transactional
    public Map<String, ImportedDocument> importedDocuments(UUID organizationId, String type, List<String> ids) {
        if (ids.isEmpty()) return Map.of();
        List<SapImportRecord> rows = SapImportRecord.find("organizationId = ?1 and documentType = ?2 and status = 'IMPORTED' and externalId in ?3", organizationId, type, ids).list();
        return rows.stream().filter(row -> row.document != null).collect(Collectors.toMap(row -> row.externalId,
                row -> new ImportedDocument(row.document.id, row.document.status)));
    }

    @Transactional
    public void completeRun(UUID organizationId, UserAccount actor, UUID runId, String status, UUID documentId, String message) {
        SapSyncRun run = SapSyncRun.find("id = ?1 and organizationId = ?2", runId, organizationId).firstResult();
        if (run == null) return;
        run.status = status; run.completedAt = Instant.now(); run.errorMessage = safe(message);
        if (documentId != null) run.cloudvaultDocument = StoredDocument.find("id = ?1 and organization.id = ?2", documentId, organizationId).firstResult();
        if ("SKIPPED".equals(status)) audit.record(actor.organization, actor, actor.fullName, "SAP_IMPORT_SKIPPED", "SAP_IMPORT", run.id, run.externalId, "SUCCESS");
    }

    @Transactional
    public void failImport(UUID organizationId, UserAccount actor, UUID runId, String type, String externalId, String message) {
        SapImportRecord record = SapImportRecord.find("organizationId = ?1 and documentType = ?2 and externalId = ?3", organizationId, type, externalId).firstResult();
        if (record != null && "IMPORTING".equals(record.status)) { record.status = "FAILED"; record.lastError = safe(message); record.lastSyncedAt = Instant.now(); }
        completeRun(organizationId, actor, runId, "FAILED", null, message);
        audit.record(actor.organization, actor, actor.fullName, "SAP_DOCUMENT_IMPORT_FAILED", "SAP_IMPORT", runId, externalId, "FAILED");
    }

    @Transactional
    public List<SapIntegrationConfig.SyncHistory> history(UUID organizationId, int limit) {
        return SapSyncRun.<SapSyncRun>find("organizationId = ?1 order by startedAt desc", organizationId).page(0, limit).list().stream()
                .map(run -> new SapIntegrationConfig.SyncHistory(run.id.toString(), run.documentType, run.externalId,
                        run.displayName, run.status, run.cloudvaultDocument == null ? null : run.cloudvaultDocument.id.toString(),
                        run.startedAt, run.completedAt, run.errorMessage)).toList();
    }

    private static StoredConnection snapshot(SapConnection value) {
        return new StoredConnection(value.mode, value.endpoint, value.authType, value.credentialsCiphertext,
                value.connectionStatus, value.lastTestedAt, value.lastError);
    }
    private static String safe(String message) { return message == null ? null : message.substring(0, Math.min(message.length(), 240)); }
}
