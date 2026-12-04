package dev.cloudvault.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RoleRequest(@NotBlank @Size(max = 20) String role) {
    public RoleRequest { role = role == null ? null : role.strip(); }
}
