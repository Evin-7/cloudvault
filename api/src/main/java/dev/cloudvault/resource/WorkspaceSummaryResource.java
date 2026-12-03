package dev.cloudvault.resource;

import dev.cloudvault.dto.WorkspaceSummaryView;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.WorkspaceSummaryService;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

@Path("/api/v1/workspace/summary") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class WorkspaceSummaryResource {
    @Inject CurrentActor actor;
    @Inject WorkspaceSummaryService summary;

    @GET
    public WorkspaceSummaryView get() { return summary.get(actor.organizationId()); }
}
