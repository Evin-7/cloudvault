package dev.cloudvault.resource;

import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.RetentionPolicyView;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.RetentionService;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.UUID;

@Path("/api/v1/retention") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class RetentionResource {
    @Inject CurrentActor actor;
    @Inject RetentionService retention;
    @GET @RolesAllowed({"ADMIN", "MANAGER"})
    public PageResponse<RetentionPolicyView> list(@QueryParam("page") Integer page, @QueryParam("size") Integer size) {
        return retention.list(actor.organizationId(), Math.max(0, page == null ? 0 : page), Math.clamp(size == null ? 50 : size, 1, 100));
    }
    @PUT @Path("/{category}") @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed("ADMIN")
    public RetentionPolicyView save(@PathParam("category") String category, @Valid RetentionRequest request) {
        return retention.upsert(actor.organization(), actor.user(), category, request.retentionDays(), request.enabled());
    }
    public record RetentionRequest(@Min(1) @Max(36500) int retentionDays, boolean enabled) {}
}
