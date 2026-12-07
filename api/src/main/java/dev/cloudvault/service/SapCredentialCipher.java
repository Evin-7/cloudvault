package dev.cloudvault.service;

import tools.jackson.databind.ObjectMapper;
import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;

@ApplicationScoped
public class SapCredentialCipher {
    private static final String PREFIX = "v1:";
    private static final int NONCE_LENGTH = 12;
    @Inject ObjectMapper mapper;
    @ConfigProperty(name = "cloudvault.sap.credential-key", defaultValue = "disabled") String encodedKey;

    public boolean isConfigured() { return !encodedKey.isBlank() && !"disabled".equalsIgnoreCase(encodedKey); }

    public String encrypt(SapIntegrationConfig.Credentials credentials) {
        try {
            byte[] nonce = new byte[NONCE_LENGTH]; new SecureRandom().nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key(), new GCMParameterSpec(128, nonce));
            byte[] ciphertext = cipher.doFinal(mapper.writeValueAsBytes(credentials.toMap()));
            byte[] combined = new byte[nonce.length + ciphertext.length];
            System.arraycopy(nonce, 0, combined, 0, nonce.length); System.arraycopy(ciphertext, 0, combined, nonce.length, ciphertext.length);
            return PREFIX + Base64.getEncoder().encodeToString(combined);
        } catch (ApiException error) { throw error; }
        catch (Exception error) { throw unavailable(); }
    }

    public SapIntegrationConfig.Credentials decrypt(String value) {
        if (value == null || value.isBlank()) return new SapIntegrationConfig.Credentials("", "", "", "", "", "");
        try {
            if (!value.startsWith(PREFIX)) throw unavailable();
            byte[] combined = Base64.getDecoder().decode(value.substring(PREFIX.length()));
            if (combined.length <= NONCE_LENGTH) throw unavailable();
            byte[] nonce = java.util.Arrays.copyOfRange(combined, 0, NONCE_LENGTH);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, nonce));
            byte[] clear = cipher.doFinal(java.util.Arrays.copyOfRange(combined, NONCE_LENGTH, combined.length));
            Map<?, ?> values = mapper.readValue(clear, Map.class);
            return new SapIntegrationConfig.Credentials(get(values, "apiKey"), get(values, "username"), get(values, "password"),
                    get(values, "clientId"), get(values, "clientSecret"), get(values, "tokenUrl"));
        } catch (ApiException error) { throw error; }
        catch (Exception error) { throw unavailable(); }
    }

    private SecretKeySpec key() {
        try {
            byte[] key = Base64.getDecoder().decode(encodedKey);
            if (key.length != 32) throw new IllegalArgumentException();
            return new SecretKeySpec(key, "AES");
        } catch (RuntimeException error) { throw unavailable(); }
    }
    private static String get(Map<?, ?> values, String key) { Object value = values.get(key); return value instanceof String text ? text : ""; }
    private static ApiException unavailable() { return new ApiException(Response.Status.SERVICE_UNAVAILABLE, "SAP credentials are not configured on this server."); }
}
