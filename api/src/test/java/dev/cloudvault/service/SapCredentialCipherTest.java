package dev.cloudvault.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import dev.cloudvault.exception.ApiException;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class SapCredentialCipherTest {
    @Test
    void unsetServerKeyDoesNotBlockDemoModeButCannotEncryptLiveCredentials() {
        SapCredentialCipher cipher = new SapCredentialCipher();
        cipher.mapper = JsonMapper.builder().build();
        cipher.encodedKey = "disabled";
        assertFalse(cipher.isConfigured());
        assertThrows(ApiException.class, () -> cipher.encrypt(new SapIntegrationConfig.Credentials("key", "", "", "", "", "")));
    }

    @Test
    void encryptsAndDecryptsSecretsWithoutEmbeddingPlaintext() {
        SapCredentialCipher cipher = new SapCredentialCipher();
        cipher.mapper = JsonMapper.builder().build();
        cipher.encodedKey = Base64.getEncoder().encodeToString(new byte[32]);
        SapIntegrationConfig.Credentials expected = new SapIntegrationConfig.Credentials(
                "api-key-secret", "svc-user", "password-secret", "client-id", "client-secret", "https://sap.example/token");

        String ciphertext = cipher.encrypt(expected);
        assertFalse(ciphertext.contains("api-key-secret"));
        assertFalse(ciphertext.contains("password-secret"));
        assertEquals(expected, cipher.decrypt(ciphertext));
    }

    @Test
    void rejectsTamperedCredentialCiphertext() {
        SapCredentialCipher cipher = new SapCredentialCipher();
        cipher.mapper = JsonMapper.builder().build();
        cipher.encodedKey = Base64.getEncoder().encodeToString(new byte[32]);
        String ciphertext = cipher.encrypt(new SapIntegrationConfig.Credentials("api-key-secret", "", "", "", "", ""));
        String tampered = ciphertext.substring(0, ciphertext.length() - 2) + "AA";
        assertThrows(ApiException.class, () -> cipher.decrypt(tampered));
    }
}
