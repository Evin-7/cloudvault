package dev.cloudvault.resource;

import dev.cloudvault.dto.SettingsView;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.SettingsService;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

@Path("/api/v1/settings") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class SettingsResource {
    @Inject CurrentActor actor;
    @Inject SettingsService settings;
    @GET public SettingsView get() { return settings.get(actor.organization()); }
    @PUT @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed("ADMIN")
    public SettingsView update(@Valid SettingsService.WorkspaceSettings request) { return settings.update(actor.organization(), actor.user(), request); }
}
