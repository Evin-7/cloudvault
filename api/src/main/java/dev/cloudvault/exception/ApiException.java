package dev.cloudvault.exception;

import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;

public class ApiException extends WebApplicationException {
    public ApiException(Response.Status status, String message) {
        super(message, status);
    }
}
