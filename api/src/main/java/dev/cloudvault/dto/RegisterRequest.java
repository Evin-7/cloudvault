package dev.cloudvault.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterRequest(@NotBlank @Size(min = 2, max = 140) String organizationName,
                              @NotBlank @Size(min = 2, max = 120) String name,
                              @Email @NotBlank String email,
                              @NotBlank @Size(min = 12, max = 100) String password) {}
