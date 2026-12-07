package dev.cloudvault.service;

import tools.jackson.databind.ObjectMapper;
import dev.cloudvault.dto.DocumentView;
import dev.cloudvault.entity.SapSyncRun;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.storage.ObjectStorage;
import dev.cloudvault.storage.UploadMetadata;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Instance;
import jakarta.inject.Inject;
import jakarta.ws.rs.core.Response;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@ApplicationScoped
public class SapIntegrationService {
    @Inject SapIntegrationStore store;
    @Inject SapCredentialCipher cipher;
    @Inject SapEndpointPolicy endpointPolicy;
    @Inject Instance<SapProvider> providers;
    @Inject DocumentService documents;
    @Inject ObjectStorage storage;
    @Inject ObjectMapper mapper;

    public SapIntegrationConfig.ConnectionView connectionView(UUID organizationId) { return store.connectionView(organizationId); }

    public void saveConnection(UUID organizationId, UserAccount actor, ConnectionRequest request) {
        String mode = normalizeMode(request.mode());
        if (SapIntegrationConfig.DEMO.equals(mode)) {
            store.saveConnection(organizationId, actor, mode, null, "NONE", null); return;
        }
        String endpoint = request.endpoint() == null || request.endpoint().isBlank()
                ? SapIntegrationConfig.HUB.equals(mode) ? "https://sandbox.api.sap.com/s4hanacloud" : null : request.endpoint().strip();
        endpointPolicy.validate(mode, endpoint);
        String authType = request.authType() == null ? "" : request.authType().strip().toUpperCase(java.util.Locale.ROOT);
        if (SapIntegrationConfig.HUB.equals(mode) && !"API_KEY".equals(authType)) throw badRequest("SAP Business Accelerator Hub sandbox uses an API key.");
        if (!List.of("API_KEY", "BASIC", "OAUTH_CLIENT_CREDENTIALS").contains(authType)) throw badRequest("Choose API key, Basic authentication, or OAuth client credentials.");
        if (!cipher.isConfigured()) throw new ApiException(Response.Status.SERVICE_UNAVAILABLE, "The server needs SAP_CREDENTIAL_KEY configured before it can save live SAP credentials.");
        SapIntegrationStore.StoredConnection existing = store.connection(organizationId);
        SapIntegrationConfig.Credentials old = existing.ciphertext() == null ? emptyCredentials() : cipher.decrypt(existing.ciphertext());
        SapIntegrationConfig.Credentials credentials = new SapIntegrationConfig.Credentials(
                value(request.apiKey(), old.apiKey()), value(request.username(), old.username()), value(request.password(), old.password()),
                value(request.clientId(), old.clientId()), value(request.clientSecret(), old.clientSecret()), value(request.tokenUrl(), old.tokenUrl()));
        credentials = switch (authType) {
            case "API_KEY" -> new SapIntegrationConfig.Credentials(credentials.apiKey(), "", "", "", "", "");
            case "BASIC" -> new SapIntegrationConfig.Credentials("", credentials.username(), credentials.password(), "", "", "");
            default -> new SapIntegrationConfig.Credentials("", "", "", credentials.clientId(), credentials.clientSecret(), credentials.tokenUrl());
        };
        if (!credentials.configuredFor(authType)) throw badRequest("Enter the required credentials for the selected SAP authentication method.");
        if ("OAUTH_CLIENT_CREDENTIALS".equals(authType)) endpointPolicy.validateAuthenticationEndpoint(mode, credentials.tokenUrl());
        String encrypted = cipher.encrypt(credentials);
        store.saveConnection(organizationId, actor, mode, endpoint, authType, encrypted);
    }

    public SapIntegrationConfig.ConnectionTest testConnection(UUID organizationId, UserAccount actor) {
        var connection = loadConnection(organizationId);
        try {
            var result = provider(connection.mode()).test(connection);
            store.updateConnectionTest(organizationId, actor, true, null);
            return result;
        } catch (RuntimeException error) {
            String message = safeMessage(error, "SAP connection test failed. Check the configured endpoint and credentials.");
            store.updateConnectionTest(organizationId, actor, false, message);
            throw error instanceof ApiException apiError ? apiError : new ApiException(Response.Status.BAD_GATEWAY, message);
        }
    }

    public SapIntegrationConfig.BusinessPage list(UUID organizationId, String type, String search, String cursor, int limit) {
        validateType(type);
        var connection = loadConnection(organizationId);
        var result = provider(connection.mode()).list(connection, type,
                search == null ? null : search.substring(0, Math.min(search.length(), 100)), cursor, Math.clamp(limit, 1, 50));
        Map<String, SapIntegrationStore.ImportedDocument> imported = store.importedDocuments(organizationId, type, result.items().stream().map(SapIntegrationConfig.BusinessRecord::externalId).toList());
        List<SapIntegrationConfig.BusinessRecord> items = result.items().stream().map(item -> {
            SapIntegrationStore.ImportedDocument importedDocument = imported.get(item.externalId());
            return new SapIntegrationConfig.BusinessRecord(item.type(), item.externalId(), item.displayName(), item.createdAt(), item.fields(), importedDocument != null,
                    importedDocument == null ? null : importedDocument.id().toString(), importedDocument == null ? null : importedDocument.status());
        }).toList();
        return new SapIntegrationConfig.BusinessPage(items, result.nextCursor(), result.total());
    }

    public SapIntegrationConfig.ImportResult importRecord(UUID organizationId, UserAccount actor, String type, String externalId) {
        validateType(type);
        if (externalId == null || externalId.isBlank() || externalId.length() > 160 || externalId.chars().anyMatch(Character::isISOControl)) throw badRequest("Choose a valid SAP document identifier.");
        SapSyncRun run = store.beginRun(organizationId, actor, type, externalId, externalId);
        SapIntegrationStore.Reservation reservation;
        try { reservation = store.reserve(organizationId, type, externalId); }
        catch (RuntimeException error) {
            reservation = store.findReservation(organizationId, type, externalId);
            if (reservation == null) throw error;
        }
        if ("IMPORTED".equals(reservation.status())) {
            store.completeRun(organizationId, actor, run.id, "SKIPPED", reservation.documentId(), "This SAP record was already imported.");
            return new SapIntegrationConfig.ImportResult("SKIPPED", "This SAP record is already in CloudVault.",
                    reservation.documentId() == null ? null : reservation.documentId().toString(), externalId, type);
        }
        if ("IMPORTING".equals(reservation.status())) {
            store.completeRun(organizationId, actor, run.id, "FAILED", null, "Another import is already processing this SAP record.");
            throw duplicateInProgress();
        }

        UUID documentId = UUID.randomUUID(); String objectKey = organizationId + "/" + documentId + "/v1/" + UUID.randomUUID();
        Path temp = null; boolean stored = false; boolean documentSaved = false;
        try {
            var connection = loadConnection(organizationId);
            SapIntegrationConfig.BusinessRecord record = provider(connection.mode()).get(connection, type, externalId);
            byte[] contents = mapper.writeValueAsBytes(Map.of("sourceSystem", "SAP", "connectionMode", connection.mode(),
                    "documentType", type, "externalId", record.externalId(), "displayName", record.displayName(),
                    "retrievedAt", java.time.Instant.now().toString(), "odataRecord", record.fields()));
            String checksum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(contents));
            temp = Files.createTempFile("cloudvault-sap-", ".json"); Files.write(temp, contents);
            String fileName = fileName(type, externalId);
            storage.put(objectKey, temp, "application/json", checksum); stored = true;
            String description = "Metadata snapshot imported from SAP " + type.replace('_', ' ').toLowerCase(java.util.Locale.ROOT) + " record " + externalId + ".";
            DocumentView document = documents.saveSapImport(documentId, actor.organization, actor,
                    new UploadMetadata(fileName, "application/json", contents.length, checksum), description,
                    objectKey, reservation.importId(), run.id, record.displayName());
            documentSaved = true;
            return new SapIntegrationConfig.ImportResult("IMPORTED", "SAP metadata snapshot imported into CloudVault.", document.id().toString(), externalId, type);
        } catch (RuntimeException error) {
            String message = safeMessage(error, "The SAP record could not be imported. Please retry.");
            if (stored && !documentSaved) try { storage.delete(objectKey); } catch (RuntimeException ignored) { }
            if (!documentSaved) store.failImport(organizationId, actor, run.id, type, externalId, message);
            throw error instanceof ApiException apiError ? apiError : new ApiException(Response.Status.BAD_GATEWAY, message);
        } catch (Exception error) {
            String message = "The SAP record could not be imported. Please retry.";
            if (stored && !documentSaved) try { storage.delete(objectKey); } catch (RuntimeException ignored) { }
            if (!documentSaved) store.failImport(organizationId, actor, run.id, type, externalId, message);
            throw new ApiException(Response.Status.BAD_GATEWAY, message);
        } finally {
            if (temp != null) try { Files.deleteIfExists(temp); } catch (Exception ignored) { }
        }
    }

    public List<SapIntegrationConfig.SyncHistory> history(UUID organizationId, int limit) { return store.history(organizationId, Math.clamp(limit, 1, 100)); }

    private SapIntegrationConfig.Connection loadConnection(UUID organizationId) {
        var value = store.connection(organizationId);
        var credentials = cipher.decrypt(value.ciphertext());
        return new SapIntegrationConfig.Connection(value.mode(), value.endpoint(), value.authType(), credentials);
    }
    private SapProvider provider(String mode) { return providers.stream().filter(item -> item.supports(mode)).findFirst().orElseThrow(() -> new ApiException(Response.Status.SERVICE_UNAVAILABLE, "This SAP connection mode is unavailable.")); }
    private static String normalizeMode(String mode) {
        String value = mode == null ? "" : mode.strip().toUpperCase(java.util.Locale.ROOT);
        if (!List.of(SapIntegrationConfig.DEMO, SapIntegrationConfig.HUB, SapIntegrationConfig.S4HANA).contains(value)) throw badRequest("Choose Demo, SAP Business Accelerator Hub, or S/4HANA.");
        return value;
    }
    private static void validateType(String type) { DemoSapProvider.validateType(type); }
    private static String value(String next, String previous) { return next == null || next.isBlank() ? previous : next.strip(); }
    private static SapIntegrationConfig.Credentials emptyCredentials() { return new SapIntegrationConfig.Credentials("", "", "", "", "", ""); }
    private static String fileName(String type, String id) { return ("SAP_" + type + "_" + id + ".json").replaceAll("[^A-Za-z0-9._-]", "_").substring(0, Math.min(240, ("SAP_" + type + "_" + id + ".json").replaceAll("[^A-Za-z0-9._-]", "_").length())); }
    private static String safeMessage(RuntimeException error, String fallback) {
        if (error instanceof ApiException apiError) return apiError.getMessage();
        if (error instanceof IllegalArgumentException argument) return argument.getMessage();
        return fallback;
    }
    private static ApiException badRequest(String message) { return new ApiException(Response.Status.BAD_REQUEST, message); }
    private static ApiException duplicateInProgress() { return new ApiException(Response.Status.CONFLICT, "This SAP record is already being imported. Refresh the list in a moment."); }

    public record ConnectionRequest(String mode, String endpoint, String authType, String apiKey, String username,
                                   String password, String clientId, String clientSecret, String tokenUrl) {}
    public record ImportRequest(String type, String externalId) {}
}
