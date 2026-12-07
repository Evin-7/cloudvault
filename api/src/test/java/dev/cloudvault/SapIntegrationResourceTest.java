package dev.cloudvault;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.cloudvault.storage.S3ObjectStorage;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

@QuarkusTest
class SapIntegrationResourceTest {
    private static final String PASSWORD = "A-long-test-password-2026!";
    private static final S3ObjectStorage storage = Mockito.mock(S3ObjectStorage.class);

    @BeforeAll
    static void installPrivateTestStorage() { QuarkusMock.installMockForType(storage, S3ObjectStorage.class); }

    @BeforeEach
    void resetStorageMock() { Mockito.reset(storage); }

    @Test
    void demoConnectionListsSampleRecordsAndImportsOnce() {
        String token = register("sap-admin-" + UUID.randomUUID() + "@cloudvault.test");

        given().auth().oauth2(token).get("/api/v1/integrations/sap")
                .then().statusCode(200).body("connection.mode", equalTo("DEMO"))
                .body("documentTypes", hasSize(3));
        given().auth().oauth2(token).post("/api/v1/integrations/sap/connection/test")
                .then().statusCode(200).body("connected", equalTo(true));
        given().auth().oauth2(token).queryParam("type", "PURCHASE_ORDERS").get("/api/v1/integrations/sap/documents")
                .then().statusCode(200).body("items", hasSize(3));

        String externalId = "4500008124";
        Response firstImport = given().auth().oauth2(token).contentType("application/json")
                .body("{\"type\":\"PURCHASE_ORDERS\",\"externalId\":\"" + externalId + "\"}")
                .post("/api/v1/integrations/sap/imports").then().statusCode(200)
                .body("status", equalTo("IMPORTED")).extract().response();
        String documentId = firstImport.jsonPath().getString("documentId");

        given().auth().oauth2(token).contentType("application/json")
                .body("{\"type\":\"PURCHASE_ORDERS\",\"externalId\":\"" + externalId + "\"}")
                .post("/api/v1/integrations/sap/imports").then().statusCode(200)
                .body("status", equalTo("SKIPPED")).body("documentId", equalTo(documentId));
        given().auth().oauth2(token).get("/api/v1/integrations/sap/history")
                .then().statusCode(200).body("", hasSize(2));

        Mockito.verify(storage, Mockito.times(1)).put(Mockito.anyString(), Mockito.any(), Mockito.eq("application/json"), Mockito.anyString());
    }

    @Test
    void viewerCannotAccessIntegrationEndpoints() {
        String adminToken = register("sap-owner-" + UUID.randomUUID() + "@cloudvault.test");
        String viewerEmail = "sap-viewer-" + UUID.randomUUID() + "@cloudvault.test";
        given().auth().oauth2(adminToken).contentType("application/json").body("""
                {"name":"SAP Read Only","email":"%s","temporaryPassword":"%s","role":"VIEWER"}
                """.formatted(viewerEmail, PASSWORD)).post("/api/v1/users").then().statusCode(201);
        String viewerToken = given().contentType("application/json").body("""
                {"email":"%s","password":"%s"}
                """.formatted(viewerEmail, PASSWORD)).post("/api/v1/auth/login").then().statusCode(200).extract().path("accessToken");

        assertEquals(403, given().auth().oauth2(viewerToken).get("/api/v1/integrations/sap").statusCode());
        assertEquals(403, given().auth().oauth2(viewerToken).queryParam("type", "PURCHASE_ORDERS")
                .get("/api/v1/integrations/sap/documents").statusCode());
    }

    private static String register(String email) {
        return given().contentType("application/json").body("""
                {"organizationName":"SAP Demo Workspace","name":"Integration Admin","email":"%s","password":"%s"}
                """.formatted(email, PASSWORD)).post("/api/v1/auth/register").then().statusCode(200).extract().path("accessToken");
    }
}
