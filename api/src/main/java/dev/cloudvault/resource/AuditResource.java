package dev.cloudvault.resource;

import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.service.AuditService;
import dev.cloudvault.service.CurrentActor;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@Path("/api/v1/audit") @RolesAllowed({"ADMIN", "MANAGER"})
public class AuditResource {
    @Inject CurrentActor actor;
    @Inject AuditService audit;
    @GET @Produces(MediaType.APPLICATION_JSON)
    public PageResponse<AuditService.AuditView> list(@QueryParam("q") String q, @QueryParam("action") String action,
            @QueryParam("page") Integer page, @QueryParam("size") Integer size) {
        return audit.list(actor.organizationId(), Math.max(0, page == null ? 0 : page), Math.clamp(size == null ? 25 : size, 1, 100), q, action);
    }
    @GET @Path("/export") @Produces("text/csv")
    public Response export() { return Response.ok(audit.export(actor.organizationId())).header("Content-Disposition", "attachment; filename=cloudvault-audit.csv").build(); }
}
