package dev.cloudvault.resource;

import dev.cloudvault.dto.DocumentView;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.VersionView;
import dev.cloudvault.entity.DocumentStatus;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.DocumentService;
import dev.cloudvault.service.ObjectDeletionWorker;
import dev.cloudvault.storage.ObjectStorage;
import dev.cloudvault.storage.UploadMetadata;
import dev.cloudvault.storage.UploadValidator;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import java.io.IOException;
import java.time.DateTimeException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import jakarta.annotation.security.RolesAllowed;

@Path("/api/v1/documents")
@Authenticated
public class DocumentResource {
    private static final Logger LOG = Logger.getLogger(DocumentResource.class);
    @Inject CurrentActor actor;
    @Inject DocumentService documents;
    @Inject UploadValidator validator;
    @Inject ObjectStorage storage;
    @Inject ObjectDeletionWorker deletionWorker;

    @GET @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Search and page through organization documents")
    public PageResponse<DocumentView> list(@QueryParam("collection") String collection,
            @QueryParam("q") String search, @QueryParam("category") String category,
            @QueryParam("fileType") String fileType, @QueryParam("status") String status,
            @QueryParam("folderId") String folderId, @QueryParam("createdAfter") String createdAfter,
            @QueryParam("createdBefore") String createdBefore, @QueryParam("sortBy") String sortBy,
            @QueryParam("sortDirection") String sortDirection, @QueryParam("page") Integer page,
            @QueryParam("size") Integer size) {
        validateDateRange(createdAfter, createdBefore);
        UUID folder = parseOptionalUuid(folderId, "folder");
        int safePage = Math.max(0, page == null ? 0 : page);
        int safeSize = Math.clamp(size == null ? 10 : size, 1, 100);
        return documents.list(actor.organizationId(), collection, search, category, fileType, status, folder,
                createdAfter, createdBefore, sortBy, sortDirection, safePage, safeSize);
    }

    private static void validateDateRange(String createdAfter, String createdBefore) {
        Instant start = parseOptionalInstant(createdAfter, "createdAfter");
        Instant end = parseOptionalInstant(createdBefore, "createdBefore");
        if (start != null && end != null && end.isBefore(start)) {
            throw new ApiException(Response.Status.BAD_REQUEST,
                    "The end date cannot be earlier than the start date.",
                    java.util.Map.of("createdBefore", "Choose an end date on or after the start date."));
        }
    }

    private static Instant parseOptionalInstant(String value, String field) {
        if (value == null || value.isBlank()) return null;
        try {
            return Instant.parse(value);
        } catch (DateTimeException error) {
            throw new ApiException(Response.Status.BAD_REQUEST,
                    "Choose a valid date range.", java.util.Map.of(field, "Choose a valid date."));
        }
    }

    @POST @Consumes(MediaType.MULTIPART_FORM_DATA) @Produces(MediaType.APPLICATION_JSON)
    @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    @Operation(summary = "Upload a file into private object storage")
    public Response upload(@RestForm("file") FileUpload file, @RestForm("description") String description,
                           @RestForm("category") String category, @RestForm("folderId") String folderId,
                           @RestForm("tags") List<String> tags) {
        UploadMetadata metadata = validator.inspect(file);
        UUID docId = UUID.randomUUID(); String key = objectKey(actor.organizationId(), docId, 1);
        putObject(key, file, metadata);
        try {
            DocumentView view = documents.saveUpload(docId, actor.organization(), actor.user(), metadata,
                    parseOptionalUuid(folderId, "folder"), description, category, tags, key);
            return Response.status(Response.Status.CREATED).entity(view).build();
        } catch (RuntimeException error) { cleanupFailedUpload(key, error); throw error; }
    }

    @GET @Path("/{id}") @Produces(MediaType.APPLICATION_JSON)
    public DocumentView get(@PathParam("id") UUID id) { return documents.get(actor.organizationId(), id); }

    @PATCH @Path("/{id}") @Consumes(MediaType.APPLICATION_JSON) @Produces(MediaType.APPLICATION_JSON)
    @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    public DocumentView update(@PathParam("id") UUID id, @Valid DocumentService.UpdateDocument request) {
        return documents.update(actor.organizationId(), actor.user(), id, request);
    }

    @GET @Path("/{id}/content")
    public Response content(@PathParam("id") UUID id, @QueryParam("disposition") String disposition) {
        String event = "inline".equalsIgnoreCase(disposition) ? "DOCUMENT_PREVIEW" : "DOCUMENT_DOWNLOAD";
        StoredDocument record = documents.markAccessed(actor.organizationId(), actor.user(), id, event);
        boolean inline = "inline".equalsIgnoreCase(disposition) && safePreviewType(record.contentType);
        StreamingOutput stream = output -> {
            try { storage.download(record.objectKey, output); }
            catch (RuntimeException error) { LOG.errorf("Document stream failed for document %s (%s)", record.id, error.getClass().getSimpleName()); throw new IOException("File stream failed"); }
        };
        String fileName = record.name.replace("\"", "").replace("\r", "").replace("\n", "");
        return Response.ok(stream).type(record.contentType)
                .header("Content-Disposition", (inline ? "inline" : "attachment") + "; filename=\"" + fileName + "\"")
                .header("X-Content-Type-Options", "nosniff").build();
    }

    @POST @Path("/{id}/versions") @Consumes(MediaType.MULTIPART_FORM_DATA) @Produces(MediaType.APPLICATION_JSON)
    @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    public DocumentView addVersion(@PathParam("id") UUID id, @RestForm("file") FileUpload file) {
        UploadMetadata metadata = validator.inspect(file); UUID orgId = actor.organizationId(); String key = objectKey(orgId, id, System.nanoTime());
        putObject(key, file, metadata);
        try { return documents.addVersion(orgId, actor.user(), id, metadata, key); }
        catch (RuntimeException error) { cleanupFailedUpload(key, error); throw error; }
    }

    @GET @Path("/{id}/versions") @Produces(MediaType.APPLICATION_JSON)
    public List<VersionView> versions(@PathParam("id") UUID id) { return documents.versions(actor.organizationId(), id); }

    @GET @Path("/{id}/versions/{versionNumber}/content")
    public Response versionContent(@PathParam("id") UUID id, @PathParam("versionNumber") int versionNumber) {
        DocumentService.VersionContent version = documents.versionContent(actor.organizationId(), actor.user(), id, versionNumber);
        StreamingOutput stream = output -> {
            try { storage.download(version.objectKey(), output); }
            catch (RuntimeException error) { LOG.errorf("Document version stream failed for document %s (%s)", id, error.getClass().getSimpleName()); throw new IOException("File stream failed"); }
        };
        String fileName = version.name().replace("\"", "").replace("\r", "").replace("\n", "");
        return Response.ok(stream).type(version.contentType()).header("Content-Disposition", "attachment; filename=\"" + fileName + "\"")
                .header("X-Content-Type-Options", "nosniff").build();
    }

    @POST @Path("/{id}/versions/{versionNumber}/restore") @Produces(MediaType.APPLICATION_JSON)
    @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    public DocumentView restoreVersion(@PathParam("id") UUID id, @PathParam("versionNumber") int versionNumber) {
        UUID orgId = actor.organizationId(); String sourceKey = documents.versionObjectKey(orgId, id, versionNumber);
        String targetKey = objectKey(orgId, id, System.nanoTime());
        try { storage.copy(sourceKey, targetKey); return documents.restoreVersion(orgId, actor.user(), id, versionNumber, targetKey); }
        catch (RuntimeException error) { cleanupFailedUpload(targetKey, error); throw error; }
    }

    @POST @Path("/{id}/copy") @Consumes(MediaType.APPLICATION_JSON) @Produces(MediaType.APPLICATION_JSON)
    @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    public Response copy(@PathParam("id") UUID id, @Valid CopyRequest request) {
        UUID orgId = actor.organizationId(); String key = objectKey(orgId, UUID.randomUUID(), 1);
        try { storage.copy(documents.objectKey(orgId, id), key); return Response.status(Response.Status.CREATED).entity(documents.copy(orgId, actor.user(), id, request == null ? null : request.folderId(), request == null ? null : request.name(), key)).build(); }
        catch (RuntimeException error) { cleanupFailedUpload(key, error); throw error; }
    }

    @POST @Path("/{id}/archive") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView archive(@PathParam("id") UUID id) { return documents.transition(actor.organizationId(), actor.user(), id, "archive", "Manual archive"); }

    @POST @Path("/{id}/restore") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView restore(@PathParam("id") UUID id) { return documents.transition(actor.organizationId(), actor.user(), id, "restore", "Manual restore"); }

    @POST @Path("/{id}/trash") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView trash(@PathParam("id") UUID id) { return documents.transition(actor.organizationId(), actor.user(), id, "trash", "Moved to trash"); }

    @POST @Path("/{id}/restore-trash") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView restoreTrash(@PathParam("id") UUID id) { return documents.transition(actor.organizationId(), actor.user(), id, "restore-trash", "Restored from trash"); }

    @POST @Path("/{id}/favorite") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView favorite(@PathParam("id") UUID id) { return documents.toggleFavorite(actor.organizationId(), actor.user(), id, true); }

    @POST @Path("/{id}/unfavorite") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView unfavorite(@PathParam("id") UUID id) { return documents.toggleFavorite(actor.organizationId(), actor.user(), id, false); }

    @POST @Path("/{id}/legal-hold") @RolesAllowed({"ADMIN", "MANAGER"}) @Consumes(MediaType.APPLICATION_JSON) @Produces(MediaType.APPLICATION_JSON)
    public DocumentView legalHold(@PathParam("id") UUID id, @Valid LegalHoldRequest request) { return documents.setLegalHold(actor.organizationId(), actor.user(), id, request.held()); }

    @DELETE @Path("/{id}/purge") @RolesAllowed("ADMIN")
    public Response permanentlyDelete(@PathParam("id") UUID id) {
        List<String> keys = documents.queuePermanentDeletion(actor.organizationId(), actor.user(), id);
        deletionWorker.attemptNow(keys);
        return Response.noContent().build();
    }

    @DELETE @Path("/trash") @RolesAllowed("ADMIN") @Produces(MediaType.APPLICATION_JSON)
    public ClearTrashResponse clearTrash() {
        DocumentService.TrashClearResult result = documents.clearTrash(actor.organizationId(), actor.user());
        return new ClearTrashResponse(result.permanentlyDeleted(), result.retainedOnLegalHold());
    }

    @GET @Path("/{id}/presigned-download") @Produces(MediaType.APPLICATION_JSON)
    public PresignedUrl presignedDownload(@PathParam("id") UUID id) {
        DocumentView document = documents.get(actor.organizationId(), id);
        StoredDocument record = documents.markAccessed(actor.organizationId(), actor.user(), id, "DOCUMENT_DOWNLOAD_LINK_CREATED");
        return new PresignedUrl(storage.presignedDownloadUrl(record.objectKey, record.name, 300), 300);
    }

    @POST @Path("/bulk/{action}") @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"}) @Consumes(MediaType.APPLICATION_JSON) @Produces(MediaType.APPLICATION_JSON)
    @Transactional
    public List<DocumentView> bulk(@PathParam("action") String action, List<UUID> ids) {
        if (ids == null || ids.isEmpty() || ids.size() > 100) throw new ApiException(Response.Status.BAD_REQUEST, "Select between 1 and 100 documents");
        if (!List.of("archive", "restore", "trash", "restore-trash").contains(action)) throw new ApiException(Response.Status.BAD_REQUEST, "This bulk action is not supported");
        List<DocumentView> result = new ArrayList<>(); for (UUID id : ids) result.add(documents.transition(actor.organizationId(), actor.user(), id, action, "Bulk action")); return result;
    }

    private void putObject(String key, FileUpload file, UploadMetadata metadata) {
        try { storage.put(key, file.uploadedFile(), metadata.contentType(), metadata.sha256()); }
        catch (RuntimeException error) { LOG.errorf("Object upload failed (%s)", error.getClass().getSimpleName()); throw new ApiException(Response.Status.BAD_GATEWAY, "The file could not be stored. Please retry."); }
    }

    public record ClearTrashResponse(long permanentlyDeleted, long retainedOnLegalHold) {}
    private void cleanupFailedUpload(String key, RuntimeException original) {
        try { storage.delete(key); }
        catch (RuntimeException cleanup) { LOG.errorf("Upload compensation failed (%s)", cleanup.getClass().getSimpleName()); original.addSuppressed(cleanup); }
    }
    private static String objectKey(UUID organizationId, UUID documentId, long version) { return organizationId + "/" + documentId + "/v" + version + "/" + UUID.randomUUID(); }
    private static UUID parseOptionalUuid(String value, String label) {
        if (value == null || value.isBlank()) return null;
        try { return UUID.fromString(value); } catch (IllegalArgumentException error) { throw new ApiException(Response.Status.BAD_REQUEST, "The " + label + " identifier is invalid"); }
    }
    private static boolean safePreviewType(String contentType) {
        return contentType.equals("application/pdf") || contentType.startsWith("image/")
                || contentType.equals("text/plain") || contentType.equals("text/csv") || contentType.equals("application/json");
    }

    public record LegalHoldRequest(@NotNull Boolean held) {}
    public record CopyRequest(UUID folderId, @Size(max = 240) String name) {}
    public record PresignedUrl(String url, int expiresInSeconds) {}
}
