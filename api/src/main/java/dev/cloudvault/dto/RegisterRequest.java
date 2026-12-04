package dev.cloudvault.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import dev.cloudvault.validation.PasswordLength;

public record RegisterRequest(@NotBlank @Size(min = 2, max = 140) String organizationName,
                              @NotBlank @Size(min = 2, max = 120) String name,
                              @Email @NotBlank @Size(max = 254) String email,
                              @NotBlank @PasswordLength String password) {
    public RegisterRequest {
        organizationName = organizationName == null ? null : organizationName.strip();
        name = name == null ? null : name.strip();
        email = email == null ? null : email.strip();
    }
}
