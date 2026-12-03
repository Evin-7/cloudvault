package dev.cloudvault.resource;

import dev.cloudvault.dto.DashboardView;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.DashboardService;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

@Path("/api/v1/dashboard") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class DashboardResource {
    @Inject CurrentActor actor;
    @Inject DashboardService dashboard;
    @GET public DashboardView snapshot(@QueryParam("months") Integer months) { return dashboard.snapshot(actor.organizationId(), months == null ? 6 : months); }
}
