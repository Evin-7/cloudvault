package dev.cloudvault.service;

import dev.cloudvault.dto.SettingsView;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.OrganizationSettings;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import java.time.Instant;

@ApplicationScoped
public class SettingsService {
    @Inject AuditService audit;
    @Inject EntityManager entityManager;
    @Transactional
    public SettingsView get(Organization organization) {
        OrganizationSettings settings = OrganizationSettings.findById(organization.id);
        if (settings == null) { settings = new OrganizationSettings(); settings.organization = organization; settings.persist(); }
        return new SettingsView(organization.name, settings.theme, settings.storageLimitBytes, settings.notificationsEnabled);
    }
    @Transactional
    public SettingsView update(Organization organization, UserAccount actor, WorkspaceSettings request) {
        if (request.storageLimitBytes() < 104_857_600L || request.storageLimitBytes() > 10L * 1024 * 1024 * 1024 * 1024) throw new ApiException(Response.Status.BAD_REQUEST, "Storage limit must be between 100 MB and 10 TB");
        Number used = (Number) entityManager.createNativeQuery("select coalesce(sum(size_bytes),0) from document_versions where organization_id = :org")
                .setParameter("org", organization.id).getSingleResult();
        if (request.storageLimitBytes() < used.longValue()) throw new ApiException(Response.Status.CONFLICT, "Storage limit cannot be lower than current stored content");
        if (!"LIGHT".equals(request.theme()) && !"DARK".equals(request.theme())) throw new ApiException(Response.Status.BAD_REQUEST, "Theme must be LIGHT or DARK");
        OrganizationSettings settings = OrganizationSettings.findById(organization.id);
        if (settings == null) { settings = new OrganizationSettings(); settings.organization = organization; }
        settings.storageLimitBytes = request.storageLimitBytes(); settings.theme = request.theme();
        settings.notificationsEnabled = request.notificationsEnabled(); settings.updatedAt = Instant.now(); settings.persist();
        audit.record(organization, actor, actor.fullName, "WORKSPACE_SETTINGS_CHANGED", "SETTINGS", organization.id, organization.name, "SUCCESS");
        return new SettingsView(organization.name, settings.theme, settings.storageLimitBytes, settings.notificationsEnabled);
    }
    public record WorkspaceSettings(long storageLimitBytes, String theme, boolean notificationsEnabled) {}
}
