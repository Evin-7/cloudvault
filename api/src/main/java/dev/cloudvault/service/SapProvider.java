package dev.cloudvault.service;

import java.util.List;

public interface SapProvider {
    boolean supports(String mode);
    SapIntegrationConfig.ConnectionTest test(SapIntegrationConfig.Connection connection);
    SapIntegrationConfig.BusinessPage list(SapIntegrationConfig.Connection connection, String type,
                                            String search, String cursor, int limit);
    SapIntegrationConfig.BusinessRecord get(SapIntegrationConfig.Connection connection, String type, String externalId);
    record ProviderPage(List<SapIntegrationConfig.BusinessRecord> items, String nextCursor, long total) {}
}
