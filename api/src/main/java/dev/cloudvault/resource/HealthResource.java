package dev.cloudvault.resource;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Response;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

@Path("/api/v1/health")
public class HealthResource {
    @Inject DataSource dataSource;

    /** A lightweight public probe used to wake the API and database before sign-in. */
    @GET @Path("/ready")
    public Response ready() {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement statement = connection.prepareStatement("SELECT 1");
             ResultSet result = statement.executeQuery()) {
            if (result.next() && result.getInt(1) == 1) {
                return Response.noContent().header("Cache-Control", "no-store").build();
            }
        } catch (SQLException ignored) {
            return Response.status(Response.Status.SERVICE_UNAVAILABLE)
                    .header("Cache-Control", "no-store")
                    .build();
        }

        return Response.status(Response.Status.SERVICE_UNAVAILABLE)
                .header("Cache-Control", "no-store")
                .build();
    }
}
