package dev.cloudvault.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import dev.cloudvault.validation.PasswordLength;

public record CreateUserRequest(@NotBlank @Size(min = 2, max = 120) String name, @Email @NotBlank @Size(max = 254) String email,
                                @NotBlank @PasswordLength String temporaryPassword, @NotBlank @Size(max = 20) String role) {
    public CreateUserRequest {
        name = name == null ? null : name.strip();
        email = email == null ? null : email.strip();
        role = role == null ? null : role.strip();
    }
}
