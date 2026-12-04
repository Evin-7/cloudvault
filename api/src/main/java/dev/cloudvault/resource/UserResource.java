package dev.cloudvault.resource;

import dev.cloudvault.dto.AuthView;
import dev.cloudvault.dto.CreateUserRequest;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.ProfileRequest;
import dev.cloudvault.dto.RoleRequest;
import dev.cloudvault.dto.UserView;
import dev.cloudvault.entity.Role;
import dev.cloudvault.service.AuthService;
import dev.cloudvault.service.CurrentActor;
import dev.cloudvault.service.UserService;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;

@Path("/api/v1/users") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class UserResource {
    @Inject CurrentActor actor;
    @Inject UserService users;
    @Inject AuthService auth;
    @GET @RolesAllowed({"ADMIN", "MANAGER"})
    public PageResponse<UserView> list(@QueryParam("q") String q, @QueryParam("role") String role,
            @QueryParam("active") Boolean active, @QueryParam("page") Integer page, @QueryParam("size") Integer size) {
        return users.list(actor.organizationId(), Math.max(0, page == null ? 0 : page), Math.clamp(size == null ? 25 : size, 1, 100), q, role, active);
    }
    @POST @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed({"ADMIN", "MANAGER"})
    public Response create(@Valid CreateUserRequest request) { return Response.status(Response.Status.CREATED).entity(users.create(actor.organizationId(), actor.user(), request)).build(); }
    @PATCH @Path("/me") @Consumes(MediaType.APPLICATION_JSON)
    public AuthView updateProfile(@Valid ProfileRequest request) {
        UserView user = users.rename(actor.user(), request.name());
        return new AuthView(auth.accessToken(actor.user()), 900, user);
    }
    @PATCH @Path("/{id}/role") @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed({"ADMIN", "MANAGER"})
    public UserView setRole(@PathParam("id") UUID id, @Valid RoleRequest request) {
        try { return users.setRole(actor.organizationId(), actor.user(), id, Role.valueOf(request.role().strip().toUpperCase(java.util.Locale.ROOT))); }
        catch (IllegalArgumentException error) { throw new dev.cloudvault.exception.ApiException(Response.Status.BAD_REQUEST,
                "Choose a valid workspace role.", java.util.Map.of("role", "Choose a valid workspace role.")); }
    }
    @POST @Path("/{id}/activate") @RolesAllowed({"ADMIN", "MANAGER"})
    public UserView activate(@PathParam("id") UUID id) { return users.setActive(actor.organizationId(), actor.user(), id, true); }
    @POST @Path("/{id}/deactivate") @RolesAllowed({"ADMIN", "MANAGER"})
    public UserView deactivate(@PathParam("id") UUID id) { return users.setActive(actor.organizationId(), actor.user(), id, false); }
}
