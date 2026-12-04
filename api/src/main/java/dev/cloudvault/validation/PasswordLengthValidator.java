package dev.cloudvault.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
public class PasswordLengthValidator implements ConstraintValidator<PasswordLength, String> {
    private int minCodePoints;
    private int maxUtf8Bytes;

    @Override
    public void initialize(PasswordLength constraint) {
        minCodePoints = constraint.minCodePoints();
        maxUtf8Bytes = constraint.maxUtf8Bytes();
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null) return true;
        return value.codePointCount(0, value.length()) >= minCodePoints
                && value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= maxUtf8Bytes;
    }
}
