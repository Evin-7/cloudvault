package dev.cloudvault.service;

import dev.cloudvault.dto.AuthIssue;
import dev.cloudvault.dto.AuthView;
import dev.cloudvault.dto.ChangePasswordRequest;
import dev.cloudvault.dto.LoginRequest;
import dev.cloudvault.dto.RegisterRequest;
import dev.cloudvault.dto.UserView;
import dev.cloudvault.entity.Category;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.OrganizationSettings;
import dev.cloudvault.entity.RefreshToken;
import dev.cloudvault.entity.Role;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.validation.PasswordPolicy;
import io.quarkus.elytron.security.common.BcryptUtil;
import io.smallrye.jwt.build.Jwt;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Set;
import java.util.UUID;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@ApplicationScoped
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int ACCESS_TOKEN_SECONDS = 900;
    @Inject AuditService audit;
    @Inject LoginRateLimiter loginRateLimiter;
    @ConfigProperty(name = "cloudvault.refresh.days", defaultValue = "14") int refreshDays;

    @Transactional
    public AuthIssue register(RegisterRequest request) {
        requireNewPassword(request.password(), "password");
        String email = normalizeEmail(request.email());
        if (UserAccount.find("lower(email) = ?1", email).firstResult() != null) throw new ApiException(Response.Status.CONFLICT,
                "An account with this email already exists.", java.util.Map.of("email", "An account with this email already exists."));
        Organization organization = new Organization();
        organization.id = UUID.randomUUID(); organization.name = request.organizationName().trim(); organization.persist();
        UserAccount user = new UserAccount(); user.id = UUID.randomUUID(); user.organization = organization;
        user.fullName = request.name().trim(); user.email = email; user.passwordHash = BcryptUtil.bcryptHash(request.password());
        user.role = Role.ADMIN; user.active = true; user.persist();
        OrganizationSettings settings = new OrganizationSettings(); settings.organization = organization; settings.persist();
        seedCategories(organization);
        audit.record(organization, user, user.fullName, "USER_REGISTERED", "USER", user.id, user.email, "SUCCESS");
        return issue(user, UUID.randomUUID());
    }

    @Transactional(dontRollbackOn = ApiException.class)
    public AuthIssue login(LoginRequest request) {
        String email = normalizeEmail(request.email());
        if (loginRateLimiter.recordAttempt(email)) {
            audit.failedLogin();
            throw new ApiException(Response.Status.TOO_MANY_REQUESTS, "Too many sign-in attempts. Try again in 15 minutes.");
        }
        UserAccount user = UserAccount.find("select account from UserAccount account join fetch account.organization where lower(account.email) = ?1", email).firstResult();
        if (user == null || !user.active || !BcryptUtil.matches(request.password(), user.passwordHash)) {
            audit.failedLogin();
            throw new ApiException(Response.Status.UNAUTHORIZED, "Email or password is incorrect");
        }
        loginRateLimiter.clear(email);
        audit.record(user.organization, user, user.fullName, "LOGIN", "SESSION", user.id, null, "SUCCESS");
        return issue(user, UUID.randomUUID());
    }

    @Transactional(dontRollbackOn = ApiException.class)
    public AuthIssue rotate(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) throw new ApiException(Response.Status.UNAUTHORIZED, "Session expired. Sign in again.");
        String hash = digest(rawToken);
        RefreshToken existing = RefreshToken.find("select refreshToken from RefreshToken refreshToken join fetch refreshToken.user account join fetch account.organization where refreshToken.tokenHash = ?1", hash).firstResult();
        if (existing == null) throw new ApiException(Response.Status.UNAUTHORIZED, "Session expired. Sign in again.");
        if (existing.revokedAt != null) {
            RefreshToken.update("revokedAt = ?1 where familyId = ?2 and revokedAt is null", Instant.now(), existing.familyId);
            audit.record(existing.user.organization, existing.user, existing.user.fullName, "REFRESH_REUSE_BLOCKED", "SESSION", existing.user.id, null, "DENIED");
            throw new ApiException(Response.Status.UNAUTHORIZED, "Session expired. Sign in again.");
        }
        if (!existing.expiresAt.isAfter(Instant.now()) || !existing.user.active) {
            existing.revokedAt = Instant.now();
            throw new ApiException(Response.Status.UNAUTHORIZED, "Session expired. Sign in again.");
        }
        existing.revokedAt = Instant.now();
        AuthIssue next = issue(existing.user, existing.familyId);
        existing.replacedByHash = digest(next.refreshToken());
        return next;
    }

    @Transactional
    public void revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) return;
        RefreshToken token = RefreshToken.find("tokenHash", digest(rawToken)).firstResult();
        if (token != null && token.revokedAt == null) {
            token.revokedAt = Instant.now();
            audit.record(token.user.organization, token.user, token.user.fullName, "LOGOUT", "SESSION", token.user.id, null, "SUCCESS");
        }
    }

    @Transactional
    public void changePassword(UserAccount user, ChangePasswordRequest request) {
        requireNewPassword(request.newPassword(), "newPassword");
        if (!BcryptUtil.matches(request.currentPassword(), user.passwordHash)) throw new ApiException(Response.Status.BAD_REQUEST, "Current password is incorrect", java.util.Map.of("currentPassword", "Current password is incorrect."));
        if (request.currentPassword().equals(request.newPassword())) throw new ApiException(Response.Status.BAD_REQUEST, "Choose a password different from the current one", java.util.Map.of("newPassword", "Choose a password different from your current one."));
        user.passwordHash = BcryptUtil.bcryptHash(request.newPassword()); user.updatedAt = Instant.now();
        RefreshToken.update("revokedAt = ?1 where user.id = ?2 and revokedAt is null", Instant.now(), user.id);
        audit.record(user.organization, user, user.fullName, "PASSWORD_CHANGED", "USER", user.id, user.email, "SUCCESS");
    }

    public String accessToken(UserAccount user) {
        return Jwt.claims().issuer("cloudvault").subject(user.email).upn(user.email)
                .groups(Set.of(user.role.name())).claim("userId", user.id.toString())
                .claim("orgId", user.organization.id.toString()).issuedAt(Instant.now().getEpochSecond()).expiresIn(ACCESS_TOKEN_SECONDS).sign();
    }

    private AuthIssue issue(UserAccount user, UUID familyId) {
        String raw = newRefreshToken();
        RefreshToken record = new RefreshToken(); record.id = UUID.randomUUID(); record.user = user; record.familyId = familyId;
        record.tokenHash = digest(raw); record.expiresAt = Instant.now().plus(refreshDays, ChronoUnit.DAYS); record.persist();
        return new AuthIssue(new AuthView(accessToken(user), ACCESS_TOKEN_SECONDS, UserView.from(user)), raw, familyId);
    }

    private void seedCategories(Organization organization) {
        for (String name : new String[]{"General", "Finance", "Legal", "Human Resources", "Operations"}) {
            Category category = new Category(); category.id = UUID.randomUUID(); category.organization = organization; category.name = name; category.persist();
        }
    }

    public static String normalizeEmail(String value) { return value.trim().toLowerCase(java.util.Locale.ROOT); }
    private static void requireNewPassword(String value, String field) {
        if (!PasswordPolicy.accepts(value)) throw new ApiException(Response.Status.BAD_REQUEST,
                "Password must contain at least 12 characters and use no more than 72 UTF-8 bytes.",
                java.util.Map.of(field, "Use at least 12 characters and no more than 72 UTF-8 bytes."));
    }
    private static String newRefreshToken() { byte[] bytes = new byte[48]; RANDOM.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    private static String digest(String token) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException error) { throw new IllegalStateException("SHA-256 is unavailable", error); }
    }
}
