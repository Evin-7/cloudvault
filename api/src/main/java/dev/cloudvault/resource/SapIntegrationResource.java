package dev.cloudvault.resource;

import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.SapIntegrationConfig;
import dev.cloudvault.service.SapIntegrationService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.List;

@Path("/api/v1/integrations/sap")
@io.quarkus.security.Authenticated
@Produces(MediaType.APPLICATION_JSON)
public class SapIntegrationResource {
    @Inject CurrentActor actor;
    @Inject SapIntegrationService sap;

    @GET @RolesAllowed({"ADMIN", "MANAGER"})
    public SapOverview overview() {
        return new SapOverview(sap.connectionView(actor.organizationId()), List.of(
                new DocumentType("PURCHASE_ORDERS", "Purchase orders", "API_PURCHASEORDER_2 · OData V4"),
                new DocumentType("SUPPLIER_INVOICES", "Supplier invoices", "API_SUPPLIERINVOICE_PROCESS_SRV · OData V2"),
                new DocumentType("BUSINESS_PARTNERS", "Business partners", "API_BUSINESS_PARTNER · OData V2")));
    }

    @PUT @Path("/connection") @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed("ADMIN")
    public SapIntegrationConfig.ConnectionView saveConnection(@Valid ConnectionRequest request) {
        sap.saveConnection(actor.organizationId(), actor.user(), new SapIntegrationService.ConnectionRequest(
                request.mode(), request.endpoint(), request.authType(), request.apiKey(), request.username(), request.password(),
                request.clientId(), request.clientSecret(), request.tokenUrl()));
        return sap.connectionView(actor.organizationId());
    }

    @POST @Path("/connection/test") @RolesAllowed({"ADMIN", "MANAGER"})
    public SapIntegrationConfig.ConnectionTest testConnection() { return sap.testConnection(actor.organizationId(), actor.user()); }

    @GET @Path("/documents") @RolesAllowed({"ADMIN", "MANAGER"})
    public SapIntegrationConfig.BusinessPage documents(@QueryParam("type") @NotBlank String type,
            @QueryParam("q") @Size(max = 100) String search, @QueryParam("cursor") @Size(max = 5000) String cursor,
            @QueryParam("limit") @Min(1) @Max(50) Integer limit) {
        return sap.list(actor.organizationId(), type, search, cursor, limit == null ? 20 : limit);
    }

    @POST @Path("/imports") @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed({"ADMIN", "MANAGER"})
    public SapIntegrationConfig.ImportResult importDocument(@Valid ImportRequest request) {
        return sap.importRecord(actor.organizationId(), actor.user(), request.type(), request.externalId());
    }

    @GET @Path("/history") @RolesAllowed({"ADMIN", "MANAGER"})
    public List<SapIntegrationConfig.SyncHistory> history(@QueryParam("limit") @Min(1) @Max(100) Integer limit) {
        return sap.history(actor.organizationId(), limit == null ? 50 : limit);
    }

    public record SapOverview(SapIntegrationConfig.ConnectionView connection, List<DocumentType> documentTypes) {}
    public record DocumentType(String type, String label, String api) {}
    public record ConnectionRequest(@NotBlank @Size(max = 24) String mode, @Size(max = 500) String endpoint,
            @Size(max = 32) String authType, @Size(max = 2048) String apiKey, @Size(max = 254) String username,
            @Size(max = 2048) String password, @Size(max = 254) String clientId, @Size(max = 2048) String clientSecret,
            @Size(max = 500) String tokenUrl) {}
    public record ImportRequest(@NotBlank @Size(max = 40) String type, @NotBlank @Size(max = 160) String externalId) {}
}
