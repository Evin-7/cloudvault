package dev.cloudvault.service;

import dev.cloudvault.dto.CreateUserRequest;
import dev.cloudvault.dto.PageResponse;
import dev.cloudvault.dto.UserView;
import dev.cloudvault.entity.Role;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import io.quarkus.elytron.security.common.BcryptUtil;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class UserService {
    @Inject AuditService audit;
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
        if (UserAccount.find("lower(email) = ?1", email).firstResult() != null) throw new ApiException(Response.Status.CONFLICT, "This email already has an account");
        Role role = parseRole(request.role());
        if (role == Role.ADMIN && actor.role != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN, "Only an administrator can assign the admin role");
        UserAccount user = new UserAccount(); user.id = UUID.randomUUID(); user.organization = actor.organization;
        if (!user.organization.id.equals(organizationId)) throw new ApiException(Response.Status.FORBIDDEN, "Workspace access denied");
        user.fullName = request.name().strip(); user.email = email; user.passwordHash = BcryptUtil.bcryptHash(request.temporaryPassword());
        user.role = role; user.active = true; user.createdAt = Instant.now(); user.updatedAt = user.createdAt; user.persist();
        audit.record(user.organization, actor, actor.fullName, "USER_CREATED", "USER", user.id, user.email, "SUCCESS");
        return UserView.from(user);
    }
    @Transactional
    public UserView setRole(UUID organizationId, UserAccount actor, UUID id, Role role) {
        UserAccount user = require(organizationId, id);
        if (user.id.equals(actor.id)) throw new ApiException(Response.Status.CONFLICT, "You cannot change your own role");
        if (role == Role.ADMIN && actor.role != Role.ADMIN) throw new ApiException(Response.Status.FORBIDDEN, "Only an administrator can assign the admin role");
        user.role = role; user.updatedAt = Instant.now(); audit.record(user.organization, actor, actor.fullName, "ROLE_CHANGED", "USER", user.id, user.email, "SUCCESS");
        return UserView.from(user);
    }
    @Transactional
    public UserView setActive(UUID organizationId, UserAccount actor, UUID id, boolean active) {
        UserAccount user = require(organizationId, id);
        if (user.id.equals(actor.id)) throw new ApiException(Response.Status.CONFLICT, "You cannot deactivate your own account");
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
        catch (RuntimeException error) { throw new ApiException(Response.Status.BAD_REQUEST, "Choose a valid workspace role"); }
    }
}
