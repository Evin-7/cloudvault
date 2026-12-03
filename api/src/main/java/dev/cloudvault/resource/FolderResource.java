package dev.cloudvault.resource;

import dev.cloudvault.dto.FolderView;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.FolderService;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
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
import java.util.UUID;

@Path("/api/v1/folders") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class FolderResource {
    @Inject CurrentActor actor;
    @Inject FolderService folders;
    @GET public PageResponse<FolderView> list(@QueryParam("page") Integer page, @QueryParam("size") Integer size) {
        return folders.list(actor.organizationId(), Math.max(0, page == null ? 0 : page), Math.clamp(size == null ? 50 : size, 1, 100));
    }
    @POST @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    public Response create(@Valid FolderRequest request) { return Response.status(Response.Status.CREATED).entity(folders.create(actor.organization(), actor.user(), request.name(), request.parentId())).build(); }
    @PATCH @Path("/{id}") @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed({"ADMIN", "MANAGER", "EMPLOYEE"})
    public FolderView rename(@PathParam("id") UUID id, @Valid RenameRequest request) { return folders.rename(actor.organizationId(), actor.user(), id, request.name()); }
    @DELETE @Path("/{id}") @RolesAllowed({"ADMIN", "MANAGER"})
    public Response delete(@PathParam("id") UUID id) { folders.delete(actor.organizationId(), actor.user(), id); return Response.noContent().build(); }
    public record FolderRequest(@NotBlank @Size(min = 1, max = 140) String name, UUID parentId) {}
    public record RenameRequest(@NotBlank @Size(min = 1, max = 140) String name) {}
}
