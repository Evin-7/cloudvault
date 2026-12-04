package dev.cloudvault.exception;

import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;
import java.util.Map;

public class ApiException extends WebApplicationException {
    private final Map<String, String> fieldErrors;

    public ApiException(Response.Status status, String message) {
        this(status, message, Map.of());
    }

    public ApiException(Response.Status status, String message, Map<String, String> fieldErrors) {
        super(message, status);
        this.fieldErrors = Map.copyOf(fieldErrors);
    }

    public Map<String, String> fieldErrors() { return fieldErrors; }
}
