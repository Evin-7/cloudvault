package dev.cloudvault.dto;

import dev.cloudvault.entity.Role;
import dev.cloudvault.entity.UserAccount;
import java.time.Instant;
import java.util.UUID;

public record UserView(UUID id, String name, String email, Role role, String organizationName, boolean active, Instant createdAt) {
    public static UserView from(UserAccount user) {
        return new UserView(user.id, user.fullName, user.email, user.role, user.organization.name, user.active, user.createdAt);
    }
}
