package dev.cloudvault.resource;

import dev.cloudvault.dto.AuthIssue;
import dev.cloudvault.dto.UserView;
import dev.cloudvault.dto.AuthView;
import dev.cloudvault.dto.ChangePasswordRequest;
import dev.cloudvault.dto.LoginRequest;
import dev.cloudvault.dto.RegisterRequest;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.service.AuthService;
import dev.cloudvault.service.CurrentActor;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.CookieParam;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@Path("/api/v1/auth")
@Produces(MediaType.APPLICATION_JSON)
public class AuthResource {
    @Inject AuthService auth;
    @Inject CurrentActor actor;
    @ConfigProperty(name = "cloudvault.refresh.secure", defaultValue = "false") boolean secureCookie;
    @ConfigProperty(name = "cloudvault.refresh.days", defaultValue = "14") int refreshDays;
    @ConfigProperty(name = "cloudvault.auth.registration-enabled", defaultValue = "true") boolean registrationEnabled;

    @POST @Path("/register") @Consumes(MediaType.APPLICATION_JSON)
    public Response register(@Valid RegisterRequest request) {
        if (!registrationEnabled) throw new ApiException(Response.Status.FORBIDDEN, "Workspace registration is disabled");
        return issue(auth.register(request));
    }

    @POST @Path("/login") @Consumes(MediaType.APPLICATION_JSON)
    public Response login(@Valid LoginRequest request) { return issue(auth.login(request)); }

    @POST @Path("/refresh")
    public Response refresh(@CookieParam("cloudvault_refresh") String refreshToken) { return issue(auth.rotate(refreshToken)); }

    @POST @Path("/logout")
    public Response logout(@CookieParam("cloudvault_refresh") String refreshToken) {
        auth.revoke(refreshToken);
        return Response.noContent().header("Set-Cookie", cookie("", 0)).build();
    }

    @POST @Path("/change-password") @Authenticated
    @Consumes(MediaType.APPLICATION_JSON)
    public Response changePassword(@Valid ChangePasswordRequest request) {
        auth.changePassword(actor.user(), request);
        return Response.noContent().header("Set-Cookie", cookie("", 0)).build();
    }

    @GET @Path("/me") @Authenticated
    public UserView currentUser() { return UserView.from(actor.user()); }

    private Response issue(AuthIssue issue) {
        return Response.ok(issue.session()).header("Set-Cookie", cookie(issue.refreshToken(), refreshDays * 24 * 60 * 60)).build();
    }

    private String cookie(String value, int maxAge) {
        NewCookie.Builder builder = new NewCookie.Builder("cloudvault_refresh").value(value).path("/api/v1/auth")
                .httpOnly(true).secure(secureCookie).sameSite(NewCookie.SameSite.LAX).maxAge(maxAge);
        return builder.build().toString();
    }
}
