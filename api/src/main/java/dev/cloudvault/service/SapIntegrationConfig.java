package dev.cloudvault.service;

import java.util.Map;

public final class SapIntegrationConfig {
    private SapIntegrationConfig() {}
    public static final String DEMO = "DEMO";
    public static final String HUB = "SAP_API_HUB";
    public static final String S4HANA = "S4HANA";

    public record Credentials(String apiKey, String username, String password, String clientId,
                              String clientSecret, String tokenUrl) {
        public boolean configuredFor(String authType) {
            return switch (authType) {
                case "API_KEY" -> apiKey != null && !apiKey.isBlank();
                case "BASIC" -> username != null && !username.isBlank() && password != null && !password.isBlank();
                case "OAUTH_CLIENT_CREDENTIALS" -> clientId != null && !clientId.isBlank()
                        && clientSecret != null && !clientSecret.isBlank() && tokenUrl != null && !tokenUrl.isBlank();
                default -> "NONE".equals(authType);
            };
        }
        public Map<String, String> toMap() {
            return Map.of("apiKey", safe(apiKey), "username", safe(username), "password", safe(password),
                    "clientId", safe(clientId), "clientSecret", safe(clientSecret), "tokenUrl", safe(tokenUrl));
        }
        private static String safe(String value) { return value == null ? "" : value; }
    }

    public record Connection(String mode, String endpoint, String authType, Credentials credentials) {}
    public record ConnectionView(String mode, String endpoint, String authType, boolean credentialsConfigured,
                                 String status, java.time.Instant lastTestedAt, String lastError) {}
    public record ConnectionTest(boolean connected, String message, String mode, java.time.Instant testedAt) {}
    public record BusinessRecord(String type, String externalId, String displayName, String createdAt,
                                 Map<String, Object> fields, boolean imported, String cloudvaultDocumentId, String documentStatus) {}
    public record BusinessPage(java.util.List<BusinessRecord> items, String nextCursor, long total) {}
    public record ImportResult(String status, String message, String documentId, String externalId, String type) {}
    public record SyncHistory(String id, String type, String externalId, String displayName, String status,
                              String documentId, java.time.Instant startedAt, java.time.Instant completedAt,
                              String errorMessage) {}
}
