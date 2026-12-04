package dev.cloudvault.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = PasswordLengthValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.ANNOTATION_TYPE, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface PasswordLength {
    String message() default "Password length is outside the allowed range";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
    int minCodePoints() default PasswordPolicy.MIN_CODE_POINTS;
    int maxUtf8Bytes() default PasswordPolicy.MAX_UTF8_BYTES;
}
