package dev.cloudvault.exception;

import jakarta.validation.ConstraintViolationException;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import java.time.Instant;
import java.util.Map;
import org.jboss.logging.Logger;

@Provider
public class ApiExceptionMapper implements ExceptionMapper<Throwable> {
    private static final Logger LOG = Logger.getLogger(ApiExceptionMapper.class);

    @Override
    public Response toResponse(Throwable error) {
        if (error instanceof WebApplicationException web) {
            Object message = web.getResponse().getStatusInfo().getReasonPhrase();
            if (web.getMessage() != null && !web.getMessage().isBlank()) message = web.getMessage();
            return Response.status(web.getResponse().getStatus()).type(MediaType.APPLICATION_JSON_TYPE)
                    .entity(Map.of("message", message, "timestamp", Instant.now().toString())).build();
        }
        if (error instanceof ConstraintViolationException violations) {
            String message = violations.getConstraintViolations().stream().map(v -> v.getPropertyPath() + " " + v.getMessage()).sorted().findFirst().orElse("Invalid request");
            return Response.status(Response.Status.BAD_REQUEST).type(MediaType.APPLICATION_JSON_TYPE)
                    .entity(Map.of("message", message, "timestamp", Instant.now().toString())).build();
        }
        LOG.error("Unhandled API failure", error);
        return Response.serverError().type(MediaType.APPLICATION_JSON_TYPE)
                .entity(Map.of("message", "The request could not be completed", "timestamp", Instant.now().toString())).build();
    }
}
