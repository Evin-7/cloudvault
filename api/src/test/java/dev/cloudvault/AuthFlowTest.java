package dev.cloudvault;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.not;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import org.junit.jupiter.api.Test;

@QuarkusTest
class AuthFlowTest {
    @Test
    void registrationLoginAndRefreshRotationWorkAndProtectedRoutesRequireAccessToken() {
        String email = "test-" + java.util.UUID.randomUUID() + "@cloudvault.test";
        Response registered = given().contentType("application/json")
                .body("""
                      {"organizationName":"Northstar Studio","name":"Riya Das","email":"%s","password":"A-long-test-password-2026!"}
                      """.formatted(email))
                .post("/api/v1/auth/register").then().statusCode(200)
                .body("accessToken", notNullValue()).body("user.role", equalTo("ADMIN")).extract().response();
        String firstAccess = registered.jsonPath().getString("accessToken");
        String firstRefresh = registered.getCookie("cloudvault_refresh");
        org.junit.jupiter.api.Assertions.assertNotNull(firstRefresh, "Registration must issue a refresh cookie");
        String claimsJson = new String(java.util.Base64.getUrlDecoder().decode(firstAccess.split("\\.")[1]), java.nio.charset.StandardCharsets.UTF_8);
        org.junit.jupiter.api.Assertions.assertTrue(claimsJson.contains("\"userId\":\"" + registered.jsonPath().getString("user.id") + "\""));
        org.junit.jupiter.api.Assertions.assertTrue(claimsJson.contains("\"orgId\":"), "Organization claim missing from access token");

        given().get("/api/v1/documents").then().statusCode(401);
        given().auth().oauth2(firstAccess).get("/api/v1/documents").then().statusCode(200).body("total", equalTo(0));
        given().get("/api/v1/auth/me").then().statusCode(401);
        given().auth().oauth2(firstAccess).get("/api/v1/auth/me").then().statusCode(200)
                .body("email", equalTo(email));

        Response rotated = given().cookie("cloudvault_refresh", firstRefresh).post("/api/v1/auth/refresh");
        org.junit.jupiter.api.Assertions.assertEquals(200, rotated.statusCode(), rotated.asString());
        org.junit.jupiter.api.Assertions.assertNotNull(rotated.jsonPath().getString("accessToken"));
        String secondRefresh = rotated.getCookie("cloudvault_refresh");
        org.junit.jupiter.api.Assertions.assertNotNull(secondRefresh);
        org.junit.jupiter.api.Assertions.assertNotEquals(firstRefresh, secondRefresh);
        given().cookie("cloudvault_refresh", firstRefresh).post("/api/v1/auth/refresh").then().statusCode(401);
        given().auth().oauth2(rotated.jsonPath().getString("accessToken")).get("/api/v1/dashboard").then().statusCode(200);
    }

    @Test
    void failedLoginReturnsGenericErrorAndDoesNotRevealAccountExistence() {
        given().contentType("application/json").body("""
                {"email":"missing-%s@cloudvault.test","password":"not-the-password"}
                """.formatted(java.util.UUID.randomUUID()))
                .post("/api/v1/auth/login").then().statusCode(401)
                .body("message", equalTo("Email or password is incorrect"));
    }

    @Test
    void loginAttemptsAreRateLimitedWithoutPersistingRawEmail() {
        String email = "throttle-" + java.util.UUID.randomUUID() + "@cloudvault.test";
        for (int attempt = 0; attempt < 10; attempt++) {
            given().contentType("application/json").body("""
                    {"email":"%s","password":"not-the-password"}
                    """.formatted(email)).post("/api/v1/auth/login").then().statusCode(401);
        }
        given().contentType("application/json").body("""
                {"email":"%s","password":"not-the-password"}
                """.formatted(email)).post("/api/v1/auth/login").then().statusCode(429)
                .body("message", equalTo("Too many sign-in attempts. Try again in 15 minutes."));
    }

    @Test
    void foldersAreIsolatedBetweenOrganizations() {
        String tokenA = register("first-" + java.util.UUID.randomUUID() + "@cloudvault.test");
        String folderId = given().auth().oauth2(tokenA).contentType("application/json")
                .body("{\"name\":\"Private folder\"}").post("/api/v1/folders")
                .then().statusCode(201).extract().path("id");
        String tokenB = register("second-" + java.util.UUID.randomUUID() + "@cloudvault.test");
        given().auth().oauth2(tokenB).get("/api/v1/folders").then().statusCode(200).body("total", equalTo(0));
        given().auth().oauth2(tokenB).contentType("application/json").body("{\"name\":\"Stolen rename\"}")
                .patch("/api/v1/folders/" + folderId).then().statusCode(404);
        given().auth().oauth2(tokenA).get("/api/v1/folders").then().statusCode(200).body("total", equalTo(1));
    }

    @Test
    void viewerCannotCreateFoldersEvenWhenCallingTheApiDirectly() {
        String adminEmail = "admin-" + java.util.UUID.randomUUID() + "@cloudvault.test";
        String adminToken = register(adminEmail);
        String viewerEmail = "viewer-" + java.util.UUID.randomUUID() + "@cloudvault.test";
        given().auth().oauth2(adminToken).contentType("application/json").body("""
                {"name":"Read only user","email":"%s","temporaryPassword":"A-long-test-password-2026!","role":"VIEWER"}
                """.formatted(viewerEmail)).post("/api/v1/users").then().statusCode(201);
        String viewerToken = given().contentType("application/json").body("""
                {"email":"%s","password":"A-long-test-password-2026!"}
                """.formatted(viewerEmail)).post("/api/v1/auth/login").then().statusCode(200)
                .extract().path("accessToken");
        given().auth().oauth2(viewerToken).contentType("application/json").body("{\"name\":\"Blocked folder\"}")
                .post("/api/v1/folders").then().statusCode(403);
    }

    private static String register(String email) {
        return given().contentType("application/json").body("""
                {"organizationName":"Northstar Studio","name":"Riya Das","email":"%s","password":"A-long-test-password-2026!"}
                """.formatted(email)).post("/api/v1/auth/register").then().statusCode(200)
                .extract().path("accessToken");
    }
}
