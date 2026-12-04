package dev.cloudvault.service;

import dev.cloudvault.dto.CreateUserRequest;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.UserView;
import dev.cloudvault.entity.Role;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.validation.PasswordPolicy;
import io.quarkus.elytron.security.common.BcryptUtil;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class UserService {
    @Inject AuditService audit;
    @Inject EntityManager entityManager;
    @Transactional
    public PageResponse<UserView> list(UUID organizationId, int page, int size, String query, String role, Boolean active) {
        StringBuilder where = new StringBuilder("organization.id = :org");
        var params = new java.util.HashMap<String, Object>(); params.put("org", organizationId);
        if (query != null && !query.isBlank()) { where.append(" and (lower(fullName) like :q or lower(email) like :q)"); params.put("q", "%" + query.toLowerCase(java.util.Locale.ROOT) + "%"); }
        if (role != null && !role.isBlank()) { where.append(" and role = :role"); params.put("role", parseRole(role)); }
        if (active != null) { where.append(" and active = :active"); params.put("active", active); }
        var result = UserAccount.<UserAccount>find(where.toString(), params);
        long total = result.count();
        List<UserView> items = result.page(page, size).list().stream().map(UserView::from).toList();
        return new PageResponse<>(items, total, page, size);
    }
    @Transactional
    public UserView create(UUID organizationId, UserAccount actor, CreateUserRequest request) {
        String email = AuthService.normalizeEmail(request.email());
        if (UserAccount.find("lower(email) = ?1", email).firstResult() != null) throw duplicateEmail();
        Role role = parseRole(request.role());
        if (role == Role.ADMIN && actor.role != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN, "Only an administrator can assign the admin role");
        if (!PasswordPolicy.accepts(request.temporaryPassword())) throw new ApiException(Response.Status.BAD_REQUEST,
                "Password must contain at least 12 characters and use no more than 72 UTF-8 bytes.",
                java.util.Map.of("temporaryPassword", "Use at least 12 characters and no more than 72 UTF-8 bytes."));
        UserAccount user = new UserAccount(); user.id = UUID.randomUUID(); user.organization = actor.organization;
        if (!user.organization.id.equals(organizationId)) throw new ApiException(Response.Status.FORBIDDEN, "Workspace access denied");
        if (role == Role.ADMIN) {
            lockOrganization(organizationId);
            if (activeRole(organizationId, actor.id) != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN,
                    "Only an administrator can assign the admin role.", java.util.Map.of("role", "Only an administrator can assign the admin role."));
        }
        user.fullName = request.name().strip(); user.email = email; user.passwordHash = BcryptUtil.bcryptHash(request.temporaryPassword());
        user.role = role; user.active = true; user.createdAt = Instant.now(); user.updatedAt = user.createdAt; user.persist();
        audit.record(user.organization, actor, actor.fullName, "USER_CREATED", "USER", user.id, user.email, "SUCCESS");
        return UserView.from(user);
    }
    @Transactional
    public UserView setRole(UUID organizationId, UserAccount actor, UUID id, Role role) {
        lockOrganization(organizationId);
        Role actorRole = activeRole(organizationId, actor.id);
        UserAccount user = require(organizationId, id);
        if (user.id.equals(actor.id)) throw new ApiException(Response.Status.CONFLICT, "You cannot change your own role");
        if (user.role == Role.ADMIN && actorRole != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN,
                "Only an administrator can change an administrator account.", java.util.Map.of("role", "Only an administrator can change an administrator account."));
        if (role == Role.ADMIN && actorRole != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN,
                "Only an administrator can assign the admin role.", java.util.Map.of("role", "Only an administrator can assign the admin role."));
        if (user.active && user.role == Role.ADMIN && role != Role.ADMIN) ensureAnotherActiveAdmin(organizationId);
        user.role = role; user.updatedAt = Instant.now(); audit.record(user.organization, actor, actor.fullName, "ROLE_CHANGED", "USER", user.id, user.email, "SUCCESS");
        return UserView.from(user);
    }
    @Transactional
    public UserView setActive(UUID organizationId, UserAccount actor, UUID id, boolean active) {
        lockOrganization(organizationId);
        Role actorRole = activeRole(organizationId, actor.id);
        UserAccount user = require(organizationId, id);
        if (user.id.equals(actor.id)) throw new ApiException(Response.Status.CONFLICT, "You cannot deactivate your own account");
        if (user.role == Role.ADMIN && actorRole != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN,
                "Only an administrator can change an administrator account.", java.util.Map.of("active", "Only an administrator can change an administrator account."));
        if (!active && user.active && user.role == Role.ADMIN) ensureAnotherActiveAdmin(organizationId);
        user.active = active; user.updatedAt = Instant.now();
        audit.record(user.organization, actor, actor.fullName, active ? "USER_ACTIVATED" : "USER_DEACTIVATED", "USER", user.id, user.email, "SUCCESS");
        return UserView.from(user);
    }
    @Transactional
    public UserView rename(UserAccount user, String name) {
        user.fullName = name.strip(); user.updatedAt = Instant.now();
        audit.record(user.organization, user, user.fullName, "PROFILE_UPDATED", "USER", user.id, user.email, "SUCCESS");
        return UserView.from(user);
    }
    private UserAccount require(UUID organizationId, UUID id) {
        UserAccount user = UserAccount.find("id = ?1 and organization.id = ?2", id, organizationId).firstResult();
        if (user == null) throw new ApiException(Response.Status.NOT_FOUND, "Team member not found");
        return user;
    }
    private static Role parseRole(String value) {
        try { return Role.valueOf(value.strip().toUpperCase(java.util.Locale.ROOT)); }
        catch (RuntimeException error) { throw new ApiException(Response.Status.BAD_REQUEST, "Choose a valid workspace role", java.util.Map.of("role", "Choose a valid workspace role.")); }
    }

    private void lockOrganization(UUID organizationId) {
        Organization organization = entityManager.find(Organization.class, organizationId, LockModeType.PESSIMISTIC_WRITE);
        if (organization == null) throw new ApiException(Response.Status.NOT_FOUND, "Workspace not found");
    }

    private Role activeRole(UUID organizationId, UUID userId) {
        List<Role> roles = entityManager.createQuery("select user.role from UserAccount user where user.id = :userId and user.organization.id = :organizationId and user.active = true", Role.class)
                .setParameter("userId", userId).setParameter("organizationId", organizationId).setMaxResults(1).getResultList();
        if (roles.isEmpty()) throw new ApiException(Response.Status.UNAUTHORIZED, "Account is unavailable");
        return roles.getFirst();
    }

    private void ensureAnotherActiveAdmin(UUID organizationId) {
        long activeAdmins = UserAccount.count("organization.id = ?1 and role = ?2 and active = true", organizationId, Role.ADMIN);
        if (activeAdmins <= 1) throw new ApiException(Response.Status.CONFLICT,
                "The workspace must keep at least one active administrator.",
                java.util.Map.of("role", "Keep at least one active administrator in this workspace."));
    }

    private static ApiException duplicateEmail() {
        return new ApiException(Response.Status.CONFLICT, "This email already has an account.",
                java.util.Map.of("email", "An account with this email already exists."));
    }
}
