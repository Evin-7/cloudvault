package dev.cloudvault.exception;

import jakarta.validation.ConstraintViolationException;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;

/** Returns safe, stable field errors for invalid REST request bodies. */
@Provider
public class RequestValidationExceptionMapper implements ExceptionMapper<ConstraintViolationException> {
    @Override
    public Response toResponse(ConstraintViolationException error) {
        return ApiExceptionMapper.fieldError(Response.Status.BAD_REQUEST,
                "Please review the highlighted fields.", ApiExceptionMapper.validationFieldErrors(error));
    }
}
