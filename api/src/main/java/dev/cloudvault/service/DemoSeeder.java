package dev.cloudvault.service;

import dev.cloudvault.entity.Category;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.OrganizationSettings;
import dev.cloudvault.entity.Role;
import dev.cloudvault.entity.UserAccount;
import io.quarkus.elytron.security.common.BcryptUtil;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.transaction.Transactional;
import java.time.Instant;
import java.util.UUID;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

@ApplicationScoped
public class DemoSeeder {
    private static final Logger LOG = Logger.getLogger(DemoSeeder.class);
    @ConfigProperty(name = "cloudvault.demo.seed-enabled", defaultValue = "false") boolean enabled;
    @ConfigProperty(name = "cloudvault.demo.admin-email", defaultValue = "admin@cloudvault.local") String email;
    @ConfigProperty(name = "cloudvault.demo.admin-password", defaultValue = "") String password;

    @Transactional
    void seed(@Observes StartupEvent event) {
        if (!enabled) return;
        String profile = System.getenv("QUARKUS_PROFILE");
        if (!"dev".equals(profile)) throw new IllegalStateException("Demo seeding requires QUARKUS_PROFILE=dev");
        if (password == null || password.length() < 16) throw new IllegalStateException("Demo seeding requires a generated password of at least 16 characters");
        if (UserAccount.count() > 0) return;

        Organization organization = new Organization();
        organization.id = UUID.randomUUID(); organization.name = "CloudVault Demo"; organization.persist();
        UserAccount admin = new UserAccount();
        admin.id = UUID.randomUUID(); admin.organization = organization; admin.fullName = "CloudVault Admin";
        admin.email = AuthService.normalizeEmail(email); admin.passwordHash = BcryptUtil.bcryptHash(password);
        admin.role = Role.ADMIN; admin.active = true; admin.createdAt = Instant.now(); admin.updatedAt = admin.createdAt; admin.persist();
        OrganizationSettings settings = new OrganizationSettings(); settings.organization = organization; settings.persist();
        for (String name : new String[]{"General", "Finance", "Legal", "Human Resources", "Operations"}) {
            Category category = new Category(); category.id = UUID.randomUUID(); category.organization = organization; category.name = name; category.persist();
        }
        LOG.info("Created the local development workspace and demo administrator.");
    }
}
