package dev.cloudvault.dto;

import java.util.UUID;

public record AuthIssue(AuthView session, String refreshToken, UUID familyId) {}
