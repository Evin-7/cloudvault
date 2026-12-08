package dev.cloudvault.service;

import dev.cloudvault.entity.Category;
import dev.cloudvault.entity.Organization;
import dev.cloudvault.entity.OrganizationSettings;
import dev.cloudvault.entity.Role;
import dev.cloudvault.entity.DocumentVersion;
import dev.cloudvault.entity.StoredDocument;
import dev.cloudvault.entity.UserAccount;
import dev.cloudvault.storage.ObjectStorage;
import io.quarkus.elytron.security.common.BcryptUtil;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.YearMonth;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.LinkedHashSet;
import java.util.UUID;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

@ApplicationScoped
public class DemoSeeder {
    private static final Logger LOG = Logger.getLogger(DemoSeeder.class);
    @ConfigProperty(name = "cloudvault.demo.seed-enabled", defaultValue = "false") boolean enabled;
    @ConfigProperty(name = "cloudvault.demo.seed-history-enabled", defaultValue = "true") boolean seedHistoryEnabled;
    @ConfigProperty(name = "cloudvault.demo.admin-email", defaultValue = "admin@cloudvault.local") String email;
    @ConfigProperty(name = "cloudvault.demo.admin-password", defaultValue = "") String password;
    @Inject ObjectStorage storage;

    @Transactional
    void seed(@Observes StartupEvent event) {
        if (!enabled) return;
        String profile = System.getenv("QUARKUS_PROFILE");
        if (!"dev".equals(profile)) throw new IllegalStateException("Demo seeding requires QUARKUS_PROFILE=dev");
        if (password == null || password.length() < 16) throw new IllegalStateException("Demo seeding requires a generated password of at least 16 characters");
        Organization organization;
        UserAccount admin;
        if (UserAccount.count() == 0) {
            organization = new Organization();
            organization.id = UUID.randomUUID(); organization.name = "CloudVault Demo"; organization.persist();
            admin = new UserAccount();
            admin.id = UUID.randomUUID(); admin.organization = organization; admin.fullName = "CloudVault Admin";
            admin.email = AuthService.normalizeEmail(email); admin.passwordHash = BcryptUtil.bcryptHash(password);
            admin.role = Role.ADMIN; admin.active = true; admin.createdAt = Instant.now(); admin.updatedAt = admin.createdAt; admin.persist();
            OrganizationSettings settings = new OrganizationSettings(); settings.organization = organization; settings.persist();
            for (String name : new String[]{"General", "Finance", "Legal", "Human Resources", "Operations"}) {
                Category category = new Category(); category.id = UUID.randomUUID(); category.organization = organization; category.name = name; category.persist();
            }
        } else {
            admin = UserAccount.find("email", AuthService.normalizeEmail(email)).firstResult();
            if (admin == null || admin.role != Role.ADMIN || admin.organization == null || !"CloudVault Demo".equals(admin.organization.name)) return;
            organization = admin.organization;
        }
        if (seedHistoryEnabled) seedHistoricalDocuments(organization, admin);
        LOG.info("Local development demo workspace is ready.");
    }

    private void seedHistoricalDocuments(Organization organization, UserAccount admin) {
        if (StoredDocument.count("organization.id = ?1 and name like ?2", organization.id, "DEMO - %") > 0) return;

        int[] monthlyCounts = {2, 3, 4, 3, 4, 5};
        String[] categories = {"Finance", "Operations", "Legal", "Human Resources", "General"};
        String[] subjects = {"Supplier invoice register", "Purchase order summary", "Vendor review notes", "Policy acknowledgement", "Monthly close checklist"};
        List<String> uploadedKeys = new ArrayList<>();
        YearMonth currentMonth = YearMonth.now(ZoneOffset.UTC);
        try {
            int sequence = 0;
            for (int monthIndex = 0; monthIndex < monthlyCounts.length; monthIndex++) {
                YearMonth month = currentMonth.minusMonths(monthlyCounts.length - monthIndex - 1L);
                for (int itemIndex = 0; itemIndex < monthlyCounts[monthIndex]; itemIndex++) {
                    String category = categories[(monthIndex + itemIndex) % categories.length];
                    String subject = subjects[(monthIndex + itemIndex) % subjects.length];
                    String monthLabel = month.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH) + " " + month.getYear();
                    String fileName = "DEMO - " + subject + " - " + monthLabel + " - " + (itemIndex + 1) + ".txt";
                    String body = "CloudVault local demo sample\nSynthetic historical document for local development only.\nCategory: " + category + "\nPeriod: " + monthLabel + "\nRecord: " + (itemIndex + 1) + "\n";
                    byte[] bytes = body.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                    String checksum = sha256(bytes);
                    UUID documentId = UUID.randomUUID();
                    String objectKey = organization.id + "/" + documentId + "/v1/" + UUID.randomUUID();
                    Path tempFile = Files.createTempFile("cloudvault-demo-", ".txt");
                    try {
                        Files.write(tempFile, bytes);
                        uploadedKeys.add(objectKey);
                        storage.put(objectKey, tempFile, "text/plain", checksum);
                    } finally {
                        Files.deleteIfExists(tempFile);
                    }

                    Instant createdAt = month.atDay(Math.min(5 + itemIndex * 5, month.lengthOfMonth())).atTime(10 + itemIndex, 0).toInstant(ZoneOffset.UTC);
                    StoredDocument document = new StoredDocument();
                    document.id = documentId; document.organization = organization; document.owner = admin;
                    document.name = fileName; document.description = "Synthetic historical demo record for local development.";
                    document.contentType = "text/plain"; document.sizeBytes = bytes.length; document.sha256 = checksum;
                    document.objectKey = objectKey; document.status = "ACTIVE"; document.category = category;
                    document.createdAt = createdAt; document.updatedAt = createdAt; document.tags = new LinkedHashSet<>(List.of("demo", "sample"));
                    document.persist();

                    DocumentVersion version = new DocumentVersion();
                    version.id = UUID.randomUUID(); version.organization = organization; version.document = document;
                    version.versionNumber = 1; version.objectKey = objectKey; version.name = fileName;
                    version.contentType = "text/plain"; version.sizeBytes = bytes.length; version.sha256 = checksum;
                    version.createdBy = admin; version.createdAt = createdAt; version.persist();
                    sequence++;
                }
            }
            LOG.infof("Seeded %d clearly labeled local demo documents across the last six months.", sequence);
        } catch (IOException | RuntimeException error) {
            for (String key : uploadedKeys) {
                try { storage.delete(key); }
                catch (RuntimeException cleanupError) { LOG.warnf("Could not clean up a failed local demo object (%s)", cleanupError.getClass().getSimpleName()); }
            }
            throw new IllegalStateException("Local demo history could not be created", error);
        }
    }

    private static String sha256(byte[] bytes) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); }
        catch (NoSuchAlgorithmException error) { throw new IllegalStateException("SHA-256 is unavailable", error); }
    }
}
