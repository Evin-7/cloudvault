package dev.cloudvault.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ProfileRequest(@NotBlank @Size(min = 2, max = 120) String name) {
    public ProfileRequest { name = name == null ? null : name.strip(); }
}
