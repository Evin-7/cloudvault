package dev.cloudvault.service;

import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import org.eclipse.microprofile.jwt.JsonWebToken;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.core.Response;
import java.util.UUID;
import jakarta.json.JsonString;

@RequestScoped
public class CurrentActor {
    @Inject JsonWebToken token;

    public UUID userId() {
        try { return uuidClaim("userId"); }
        catch (RuntimeException error) { throw new ApiException(Response.Status.UNAUTHORIZED, "Session is invalid"); }
    }

    public UUID organizationId() {
        try { return uuidClaim("orgId"); }
        catch (RuntimeException error) { throw new ApiException(Response.Status.UNAUTHORIZED, "Session is invalid"); }
    }

    private UUID uuidClaim(String name) {
        Object claim = token.getClaim(name);
        String value = claim instanceof JsonString json ? json.getString() : claim instanceof String text ? text : null;
        if (value == null) throw new IllegalArgumentException("Missing UUID claim");
        return UUID.fromString(value);
    }

    public UserAccount user() {
        UserAccount user = UserAccount.find("id = ?1 and organization.id = ?2 and active = true", userId(), organizationId()).firstResult();
        if (user == null) throw new ApiException(Response.Status.UNAUTHORIZED, "Account is unavailable");
        return user;
    }

    public Organization organization() {
        Organization organization = Organization.findById(organizationId());
        if (organization == null) throw new ApiException(Response.Status.UNAUTHORIZED, "Workspace is unavailable");
        return organization;
    }
}
