package dev.cloudvault;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;

import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.service.DocumentService;
import dev.cloudvault.storage.UploadMetadata;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

@QuarkusTest
class FormValidationTest {
    private static final String PASSWORD = "A-long-test-password-2026!";
    @Inject DocumentService documents;
    @Inject EntityManager entityManager;

    @Test
    void validationErrorsAreSafeAndMappedToFields() {
        String suppliedEmail = "not-an-email-" + UUID.randomUUID();
        Response response = given().contentType("application/json").body("""
                {"organizationName":"Test Workspace","name":"Test User","email":"%s","password":"short"}
                """.formatted(suppliedEmail)).post("/api/v1/auth/register");

        org.junit.jupiter.api.Assertions.assertEquals(400, response.statusCode(), response.asString());
        response.then().body("message", equalTo("Please review the highlighted fields."))
                .body("fieldErrors", hasKey("email"))
                .body("fieldErrors", hasKey("password"));
        org.junit.jupiter.api.Assertions.assertFalse(response.asString().contains(suppliedEmail));
        org.junit.jupiter.api.Assertions.assertFalse(response.asString().contains("short"));
        org.junit.jupiter.api.Assertions.assertNotNull(response.jsonPath().getString("timestamp"));
    }

    @Test
    void duplicateRegistrationReturnsSafeEmailFieldError() {
        String email = "duplicate-" + UUID.randomUUID() + "@cloudvault.test";
        register(email);
        Response response = given().contentType("application/json").body("""
                {"organizationName":"Another Workspace","name":"Another User","email":"%s","password":"%s"}
                """.formatted(email.toUpperCase(java.util.Locale.ROOT), PASSWORD))
                .post("/api/v1/auth/register");

        org.junit.jupiter.api.Assertions.assertEquals(409, response.statusCode(), response.asString());
        response.then().body("fieldErrors.email", equalTo("An account with this email already exists."));
        org.junit.jupiter.api.Assertions.assertFalse(response.asString().contains(email));
    }

    @Test
    void passwordLengthUsesUnicodeCodePointsAndUtf8ByteLimit() {
        String validPassword = "🔐".repeat(12);
        Response valid = given().contentType("application/json").body("""
                {"organizationName":"Unicode Workspace","name":"Unicode User","email":"unicode-%s@cloudvault.test","password":"%s"}
                """.formatted(UUID.randomUUID(), validPassword)).post("/api/v1/auth/register");
        org.junit.jupiter.api.Assertions.assertEquals(200, valid.statusCode(), valid.asString());

        String tooManyBytes = "é".repeat(37);
        Response invalid = given().contentType("application/json").body("""
                {"organizationName":"Byte Limit Workspace","name":"Byte Limit User","email":"bytes-%s@cloudvault.test","password":"%s"}
                """.formatted(UUID.randomUUID(), tooManyBytes)).post("/api/v1/auth/register");
        org.junit.jupiter.api.Assertions.assertEquals(400, invalid.statusCode(), invalid.asString());
        invalid.then().body("fieldErrors.password", equalTo("Use at least 12 characters and no more than 72 UTF-8 bytes."));
    }

    @Test
    void nullableSettingsAndLegalHoldFlagsRequireExplicitValues() {
        String token = register("nullable-" + UUID.randomUUID() + "@cloudvault.test");
        Response settings = given().auth().oauth2(token).contentType("application/json")
                .body("{\"storageLimitBytes\":104857600,\"theme\":\"LIGHT\"}")
                .put("/api/v1/settings");
        org.junit.jupiter.api.Assertions.assertEquals(400, settings.statusCode(), settings.asString());
        settings.then().body("fieldErrors.notificationsEnabled", equalTo("This field is required."));

        Response invalidLimit = given().auth().oauth2(token).contentType("application/json")
                .body("{\"storageLimitBytes\":99999999,\"theme\":\"LIGHT\",\"notificationsEnabled\":true}")
                .put("/api/v1/settings");
        org.junit.jupiter.api.Assertions.assertEquals(400, invalidLimit.statusCode(), invalidLimit.asString());
        invalidLimit.then().body("fieldErrors.storageLimitBytes", equalTo("Value is outside the allowed range."));

        Response legalHold = given().auth().oauth2(token).contentType("application/json")
                .body("{}")
                .post("/api/v1/documents/" + UUID.randomUUID() + "/legal-hold");
        org.junit.jupiter.api.Assertions.assertEquals(400, legalHold.statusCode(), legalHold.asString());
        legalHold.then().body("fieldErrors.held", equalTo("This field is required."));
    }

    @Test
    void storageLimitCannotBeLoweredBelowRecordedUsage() {
        String email = "storage-limit-" + UUID.randomUUID() + "@cloudvault.test";
        String token = register(email);
        UserAccount actor = entityManager.createQuery("select user from UserAccount user join fetch user.organization where user.email = :email", UserAccount.class)
                .setParameter("email", email).getSingleResult();
        documents.saveUpload(UUID.randomUUID(), actor.organization, actor,
                new UploadMetadata("quota-seed.txt", "text/plain", 150L * 1024 * 1024, "a".repeat(64)),
                null, null, "General", List.of(), "test-only/" + UUID.randomUUID());

        Response response = given().auth().oauth2(token).contentType("application/json")
                .body("{\"storageLimitBytes\":104857600,\"theme\":\"LIGHT\",\"notificationsEnabled\":true}")
                .put("/api/v1/settings");
        org.junit.jupiter.api.Assertions.assertEquals(409, response.statusCode(), response.asString());
        response.then().body("fieldErrors.storageLimitBytes", equalTo("The limit cannot be lower than current storage usage."));
    }

    @Test
    void documentUpdateRejectsOverLimitFieldsWithoutTruncation() {
        String token = register("document-limits-" + UUID.randomUUID() + "@cloudvault.test");
        String longName = "n".repeat(241);
        String longDescription = "d".repeat(2001);
        String longCategory = "c".repeat(81);
        String manyTags = "\"tag\",".repeat(20) + "\"tag\"";
        Response response = given().auth().oauth2(token).contentType("application/json")
                .body("""
                      {"name":"%s","description":"%s","category":"%s","tags":[%s]}
                      """.formatted(longName, longDescription, longCategory, manyTags))
                .patch("/api/v1/documents/" + UUID.randomUUID());

        org.junit.jupiter.api.Assertions.assertEquals(400, response.statusCode(), response.asString());
        response.then().body("fieldErrors", hasKey("name"))
                .body("fieldErrors", hasKey("description"))
                .body("fieldErrors", hasKey("category"))
                .body("fieldErrors", hasKey("tags"));
    }

    @Test
    void documentDateFiltersRejectMalformedAndReversedRanges() {
        String token = register("date-filters-" + UUID.randomUUID() + "@cloudvault.test");

        given().auth().oauth2(token)
                .queryParam("createdAfter", "2026-12-03T00:00:00Z")
                .queryParam("createdBefore", "2026-12-02T00:00:00Z")
                .get("/api/v1/documents").then().statusCode(400)
                .body("fieldErrors.createdBefore", equalTo("Choose an end date on or after the start date."));

        given().auth().oauth2(token)
                .queryParam("createdAfter", "not-a-date")
                .get("/api/v1/documents").then().statusCode(400)
                .body("fieldErrors.createdAfter", equalTo("Choose a valid date."));
    }

    @Test
    void folderCreateAndRenameDuplicateConflictsNameTheField() {
        String token = register("folder-duplicate-" + UUID.randomUUID() + "@cloudvault.test");
        String firstId = given().auth().oauth2(token).contentType("application/json").body("{\"name\":\"Policies\"}")
                .post("/api/v1/folders").then().statusCode(201).extract().path("id");
        given().auth().oauth2(token).contentType("application/json").body("{\"name\":\"Policies\"}")
                .post("/api/v1/folders").then().statusCode(409)
                .body("fieldErrors.name", equalTo("A folder with that name already exists here."));

        String secondId = given().auth().oauth2(token).contentType("application/json").body("{\"name\":\"Archive\"}")
                .post("/api/v1/folders").then().statusCode(201).extract().path("id");
        given().auth().oauth2(token).contentType("application/json").body("{\"name\":\"Policies\"}")
                .patch("/api/v1/folders/" + secondId).then().statusCode(409)
                .body("fieldErrors.name", equalTo("A folder with that name already exists here."));
        org.junit.jupiter.api.Assertions.assertNotEquals(firstId, secondId);
    }

    @Test
    void categoryNamesAreCaseInsensitiveAndReturnSafeFieldErrors() {
        String token = register("category-duplicate-" + UUID.randomUUID() + "@cloudvault.test");
        given().auth().oauth2(token).contentType("application/json").body("{\"name\":\"general\"}")
                .post("/api/v1/categories").then().statusCode(409)
                .body("fieldErrors.name", equalTo("This category already exists."));
    }

    @Test
    void managerCannotModifyAdministratorAccounts() {
        String adminEmail = "owner-" + UUID.randomUUID() + "@cloudvault.test";
        Response registration = given().contentType("application/json").body("""
                {"organizationName":"Northstar Studio","name":"Workspace Owner","email":"%s","password":"%s"}
                """.formatted(adminEmail, PASSWORD)).post("/api/v1/auth/register");
        org.junit.jupiter.api.Assertions.assertEquals(200, registration.statusCode(), registration.asString());
        String adminToken = registration.jsonPath().getString("accessToken");
        String adminId = registration.jsonPath().getString("user.id");

        String managerEmail = "manager-" + UUID.randomUUID() + "@cloudvault.test";
        given().auth().oauth2(adminToken).contentType("application/json").body("""
                {"name":"Workspace Manager","email":"%s","temporaryPassword":"%s","role":"MANAGER"}
                """.formatted(managerEmail, PASSWORD)).post("/api/v1/users").then().statusCode(201);
        String managerToken = given().contentType("application/json").body("""
                {"email":"%s","password":"%s"}
                """.formatted(managerEmail, PASSWORD)).post("/api/v1/auth/login").then().statusCode(200)
                .extract().path("accessToken");

        given().auth().oauth2(managerToken).contentType("application/json").body("{\"role\":\"VIEWER\"}")
                .patch("/api/v1/users/" + adminId + "/role").then().statusCode(403)
                .body("fieldErrors.role", equalTo("Only an administrator can change an administrator account."));
        given().auth().oauth2(managerToken).post("/api/v1/users/" + adminId + "/deactivate").then().statusCode(403)
                .body("fieldErrors.active", equalTo("Only an administrator can change an administrator account."));
    }

    @Test
    void lastActiveAdminCannotBeRemovedButCanDemoteAnAdminPeer() {
        String email = "sole-admin-" + UUID.randomUUID() + "@cloudvault.test";
        Response registration = given().contentType("application/json").body("""
                {"organizationName":"Northstar Studio","name":"Workspace Owner","email":"%s","password":"%s"}
                """.formatted(email, PASSWORD)).post("/api/v1/auth/register");
        org.junit.jupiter.api.Assertions.assertEquals(200, registration.statusCode(), registration.asString());
        String token = registration.jsonPath().getString("accessToken");
        UUID ownerId = UUID.fromString(registration.jsonPath().getString("user.id"));

        given().auth().oauth2(token).contentType("application/json").body("{\"role\":\"MANAGER\"}")
                .patch("/api/v1/users/" + ownerId + "/role").then().statusCode(409)
                .body("message", equalTo("You cannot change your own role"));
        given().auth().oauth2(token).post("/api/v1/users/" + ownerId + "/deactivate").then().statusCode(409)
                .body("message", equalTo("You cannot deactivate your own account"));

        String secondAdminEmail = "second-admin-" + UUID.randomUUID() + "@cloudvault.test";
        String secondAdminId = given().auth().oauth2(token).contentType("application/json").body("""
                {"name":"Second Admin","email":"%s","temporaryPassword":"%s","role":"ADMIN"}
                """.formatted(secondAdminEmail, PASSWORD)).post("/api/v1/users").then().statusCode(201).extract().path("id");
        given().auth().oauth2(token).contentType("application/json").body("{\"role\":\"MANAGER\"}")
                .patch("/api/v1/users/" + secondAdminId + "/role").then().statusCode(200)
                .body("role", equalTo("MANAGER"));

        String thirdAdminEmail = "third-admin-" + UUID.randomUUID() + "@cloudvault.test";
        String thirdAdminId = given().auth().oauth2(token).contentType("application/json").body("""
                {"name":"Third Admin","email":"%s","temporaryPassword":"%s","role":"ADMIN"}
                """.formatted(thirdAdminEmail, PASSWORD)).post("/api/v1/users").then().statusCode(201).extract().path("id");
        given().auth().oauth2(token).post("/api/v1/users/" + thirdAdminId + "/deactivate").then().statusCode(200)
                .body("active", equalTo(false));
        given().auth().oauth2(token).get("/api/v1/users?role=ADMIN&active=true").then().statusCode(200)
                .body("total", equalTo(1));
    }

    private static String register(String email) {
        return given().contentType("application/json").body("""
                {"organizationName":"Northstar Studio","name":"Riya Das","email":"%s","password":"%s"}
                """.formatted(email, PASSWORD)).post("/api/v1/auth/register").then().statusCode(200)
                .extract().path("accessToken");
    }
}
