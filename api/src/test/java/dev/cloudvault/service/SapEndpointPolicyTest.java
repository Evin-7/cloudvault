package dev.cloudvault.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import dev.cloudvault.exception.ApiException;
import org.junit.jupiter.api.Test;

class SapEndpointPolicyTest {
    private SapEndpointPolicy policy(String allowlist) {
        SapEndpointPolicy policy = new SapEndpointPolicy();
        policy.allowedHosts = allowlist;
        policy.allowPrivateHosts = false;
        return policy;
    }

    @Test
    void rejectsNonHttpsIpLiteralAndUnapprovedHostsBeforeAnyRequest() {
        SapEndpointPolicy policy = policy("sap.company.example");
        assertBadRequest(() -> policy.validate(SapIntegrationConfig.S4HANA, "http://sap.company.example"));
        assertBadRequest(() -> policy.validate(SapIntegrationConfig.S4HANA, "https://127.0.0.1"));
        assertBadRequest(() -> policy.validate(SapIntegrationConfig.S4HANA, "https://unapproved.example"));
        assertBadRequest(() -> policy.validate(SapIntegrationConfig.HUB, "https://sandbox.api.sap.com.attacker.example/s4hanacloud"));
    }

    @Test
    void permitsOnlyTheExactApiHubSandboxEndpoint() {
        assertEquals("sandbox.api.sap.com", policy("").validate(SapIntegrationConfig.HUB,
                "https://sandbox.api.sap.com/s4hanacloud").getHost());
    }

    @Test
    void oauthUrlNeedsApprovedHostAndMayUseIdentityProviderPath() {
        SapEndpointPolicy policy = policy("unapproved.example");
        assertBadRequest(() -> policy.validateAuthenticationEndpoint(SapIntegrationConfig.S4HANA,
                "https://evil.example/oauth/token"));
        assertBadRequest(() -> policy.validateAuthenticationEndpoint(SapIntegrationConfig.HUB,
                "https://sandbox.api.sap.com/oauth/token"));
    }

    private static void assertBadRequest(Runnable action) {
        ApiException error = assertThrows(ApiException.class, action::run);
        assertEquals(400, error.getResponse().getStatus());
    }
}
