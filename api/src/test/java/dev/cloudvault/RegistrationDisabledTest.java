package dev.cloudvault;

import static io.restassured.RestAssured.given;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import java.util.Map;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(RegistrationDisabledTest.DisabledRegistrationProfile.class)
class RegistrationDisabledTest {
    @Test
    void publicWorkspaceRegistrationCanBeDisabledForDemoDeployment() {
        given().contentType("application/json").body("""
                {"organizationName":"Demo Workspace","name":"Demo Recruiter","email":"demo-%s@cloudvault.test","password":"A-long-test-password-2026!"}
                """.formatted(java.util.UUID.randomUUID()))
                .post("/api/v1/auth/register")
                .then().statusCode(403);
    }

    public static class DisabledRegistrationProfile implements io.quarkus.test.junit.QuarkusTestProfile {
        @Override
        public Map<String, String> getConfigOverrides() {
            return Map.of("cloudvault.auth.registration-enabled", "false");
        }
    }
}
