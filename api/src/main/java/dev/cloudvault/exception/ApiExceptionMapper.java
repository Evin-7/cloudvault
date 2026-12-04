package dev.cloudvault.exception;

import jakarta.validation.ConstraintViolationException;
import jakarta.validation.ElementKind;
import jakarta.validation.Path;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.jboss.logging.Logger;

@Provider
public class ApiExceptionMapper implements ExceptionMapper<Throwable> {
    private static final Logger LOG = Logger.getLogger(ApiExceptionMapper.class);

    @Override
    public Response toResponse(Throwable error) {
        ConstraintConflict uniqueConflict = uniqueConflict(error);
        if (uniqueConflict != null) return fieldError(Response.Status.CONFLICT, uniqueConflict.message(), uniqueConflict.fieldErrors());
        if (error instanceof ApiException api && !api.fieldErrors().isEmpty()) {
            return fieldError(api.getResponse().getStatusInfo().toEnum(), api.getMessage(), api.fieldErrors());
        }
        if (error instanceof WebApplicationException web) {
            Object message = web.getResponse().getStatusInfo().getReasonPhrase();
            if (web.getMessage() != null && !web.getMessage().isBlank()) message = web.getMessage();
            return Response.status(web.getResponse().getStatus()).type(MediaType.APPLICATION_JSON_TYPE)
                    .entity(Map.of("message", message, "timestamp", Instant.now().toString())).build();
        }
        if (error instanceof ConstraintViolationException violations) {
            return fieldError(Response.Status.BAD_REQUEST, "Please review the highlighted fields.", validationFieldErrors(violations));
        }
        LOG.error("Unhandled API failure", error);
        return Response.serverError().type(MediaType.APPLICATION_JSON_TYPE)
                .entity(Map.of("message", "The request could not be completed", "timestamp", Instant.now().toString())).build();
    }

    static Response fieldError(Response.Status status, String message, Map<String, String> fieldErrors) {
        return Response.status(status).type(MediaType.APPLICATION_JSON_TYPE)
                .entity(new FieldErrorResponse(message, Map.copyOf(fieldErrors), Instant.now().toString())).build();
    }

    static Map<String, String> validationFieldErrors(ConstraintViolationException violations) {
        Map<String, String> fields = new LinkedHashMap<>();
        violations.getConstraintViolations().stream()
                .sorted(Comparator.comparing((jakarta.validation.ConstraintViolation<?> item) -> fieldName(item.getPropertyPath()))
                        .thenComparingInt(ApiExceptionMapper::constraintPriority))
                .forEach(item -> {
                    String field = fieldName(item.getPropertyPath());
                    if (field != null) fields.putIfAbsent(field, safeFieldMessage(item.getConstraintDescriptor().getAnnotation().annotationType()));
                });
        if (fields.isEmpty()) fields.put("form", "Some submitted information is invalid.");
        return fields;
    }

    private static String fieldName(jakarta.validation.Path path) {
        String last = null;
        for (Path.Node node : path) {
            if (node.getKind() == ElementKind.PROPERTY) last = node.getName();
        }
        return last != null && last.matches("[A-Za-z][A-Za-z0-9]*") ? last : null;
    }

    private static int constraintPriority(jakarta.validation.ConstraintViolation<?> violation) {
        Class<?> type = violation.getConstraintDescriptor().getAnnotation().annotationType();
        if (type == NotBlank.class || type == NotNull.class) return 0;
        if (type == Email.class) return 1;
        if (type == Size.class) return 2;
        if (type == Min.class || type == Max.class) return 3;
        if (type == Pattern.class || type == dev.cloudvault.validation.PasswordLength.class) return 4;
        return 5;
    }

    private static String safeFieldMessage(Class<?> constraint) {
        if (constraint == NotBlank.class || constraint == NotNull.class) return "This field is required.";
        if (constraint == Email.class) return "Enter a valid email address.";
        if (constraint == Size.class) return "Value length is outside the allowed range.";
        if (constraint == Min.class || constraint == Max.class) return "Value is outside the allowed range.";
        if (constraint == Pattern.class) return "Choose a valid option.";
        if (constraint == dev.cloudvault.validation.PasswordLength.class) return "Use at least 12 characters and no more than 72 UTF-8 bytes.";
        return "This value is invalid.";
    }

    private static ConstraintConflict uniqueConflict(Throwable error) {
        Map<String, ConstraintConflict> known = Map.of(
                "ux_users_email_ci", new ConstraintConflict("This email already has an account.", Map.of("email", "An account with this email already exists.")),
                "users_organization_id_email_key", new ConstraintConflict("This email already has an account.", Map.of("email", "An account with this email already exists.")),
                "folders_organization_id_parent_id_name_key", new ConstraintConflict("A folder with that name already exists here.", Map.of("name", "A folder with that name already exists here.")),
                "categories_organization_id_name_key", new ConstraintConflict("This category already exists.", Map.of("name", "This category already exists.")),
                "ux_categories_org_name_ci", new ConstraintConflict("This category already exists.", Map.of("name", "This category already exists.")));
        Set<Throwable> seen = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        Throwable current = error;
        while (current != null && seen.add(current)) {
            if (current instanceof org.hibernate.exception.ConstraintViolationException violation
                    && violation.getConstraintName() != null && known.containsKey(violation.getConstraintName())) return known.get(violation.getConstraintName());
            if (current instanceof SQLException sql && "23505".equals(sql.getSQLState())) {
                String constraint = quotedConstraint(sql.getMessage());
                if (known.containsKey(constraint)) return known.get(constraint);
            }
            current = current.getCause();
        }
        return null;
    }

    private static String quotedConstraint(String message) {
        if (message == null) return null;
        String marker = "constraint \"";
        String lower = message.toLowerCase(java.util.Locale.ROOT);
        int start = lower.indexOf(marker);
        if (start < 0) return null;
        int nameStart = start + marker.length();
        int end = message.indexOf('"', nameStart);
        return end > nameStart ? message.substring(nameStart, end) : null;
    }

    private record FieldErrorResponse(String message, Map<String, String> fieldErrors, String timestamp) {}
    private record ConstraintConflict(String message, Map<String, String> fieldErrors) {}
}
