package dev.cloudvault.dto;

import dev.cloudvault.entity.RetentionPolicy;
import java.time.Instant;
import java.util.UUID;

public record RetentionPolicyView(UUID id, String category, int retentionDays, boolean enabled, Instant updatedAt) {
    public static RetentionPolicyView from(RetentionPolicy policy) { return new RetentionPolicyView(policy.id, policy.category, policy.retentionDays, policy.enabled, policy.updatedAt); }
}
