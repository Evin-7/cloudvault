package dev.cloudvault.resource;

import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.NotificationService;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;

@Path("/api/v1/notifications") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class NotificationResource {
    @Inject CurrentActor actor;
    @Inject NotificationService notifications;
    @GET public NotificationService.NotificationsPage list(@QueryParam("page") Integer page, @QueryParam("size") Integer size) {
        return notifications.list(actor.user(), Math.max(0, page == null ? 0 : page), Math.clamp(size == null ? 10 : size, 1, 50));
    }
    @POST @Path("/{id}/read") public Response markRead(@PathParam("id") UUID id) { notifications.read(actor.user(), id); return Response.noContent().build(); }
    @POST @Path("/read-all") public Response readAll() { notifications.readAll(actor.user()); return Response.noContent().build(); }
}
