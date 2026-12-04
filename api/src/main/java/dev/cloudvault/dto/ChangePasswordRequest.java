package dev.cloudvault.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import dev.cloudvault.validation.PasswordLength;

public record ChangePasswordRequest(@NotBlank @Size(max = 100) String currentPassword,
                                    @NotBlank @PasswordLength String newPassword) {}
