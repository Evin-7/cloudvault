package dev.cloudvault.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import io.quarkus.scheduler.Scheduled;

/** Persistent, per-identifier login throttling that works across API instances. */
@ApplicationScoped
public class LoginRateLimiter {
    private static final String ATTEMPT_SQL = """
            INSERT INTO auth_login_limits (identifier_hash, window_started_at, attempts, blocked_until)
            VALUES (:identifierHash, now(), 1, NULL)
            ON CONFLICT (identifier_hash) DO UPDATE SET
              attempts = CASE
                WHEN auth_login_limits.blocked_until IS NOT NULL AND auth_login_limits.blocked_until <= now() THEN 1
                WHEN auth_login_limits.window_started_at <= now() - interval '15 minutes' THEN 1
                WHEN auth_login_limits.blocked_until IS NOT NULL AND auth_login_limits.blocked_until > now() THEN auth_login_limits.attempts
                ELSE auth_login_limits.attempts + 1
              END,
              window_started_at = CASE
                WHEN auth_login_limits.blocked_until IS NOT NULL AND auth_login_limits.blocked_until <= now()
                  OR auth_login_limits.window_started_at <= now() - interval '15 minutes' THEN now()
                ELSE auth_login_limits.window_started_at
              END,
              blocked_until = CASE
                WHEN auth_login_limits.blocked_until IS NOT NULL AND auth_login_limits.blocked_until > now() THEN auth_login_limits.blocked_until
                WHEN auth_login_limits.blocked_until IS NOT NULL AND auth_login_limits.blocked_until <= now()
                  OR auth_login_limits.window_started_at <= now() - interval '15 minutes' THEN NULL
                WHEN auth_login_limits.attempts >= 10 THEN now() + interval '15 minutes'
                ELSE NULL
              END
            RETURNING (blocked_until IS NOT NULL AND blocked_until > now())
            """;

    @Inject EntityManager entityManager;

    @Transactional
    public boolean recordAttempt(String normalizedEmail) {
        Boolean blocked = (Boolean) entityManager.createNativeQuery(ATTEMPT_SQL)
                .setParameter("identifierHash", hash(normalizedEmail))
                .getSingleResult();
        return Boolean.TRUE.equals(blocked);
    }

    @Transactional
    public void clear(String normalizedEmail) {
        entityManager.createNativeQuery("delete from auth_login_limits where identifier_hash = :identifierHash")
                .setParameter("identifierHash", hash(normalizedEmail))
                .executeUpdate();
    }

    @Scheduled(every = "1h", delayed = "5m")
    @Transactional
    void pruneExpiredEntries() {
        entityManager.createNativeQuery("delete from auth_login_limits where window_started_at < now() - interval '1 day'")
                .executeUpdate();
    }

    private static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 is unavailable", error);
        }
    }
}
