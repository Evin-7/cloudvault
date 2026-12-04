package dev.cloudvault.validation;

import java.nio.charset.StandardCharsets;

public final class PasswordPolicy {
    public static final int MIN_CODE_POINTS = 12;
    public static final int MAX_UTF8_BYTES = 72;

    private PasswordPolicy() {}

    public static boolean accepts(String password) {
        return password != null
                && password.codePointCount(0, password.length()) >= MIN_CODE_POINTS
                && password.getBytes(StandardCharsets.UTF_8).length <= MAX_UTF8_BYTES;
    }
}
