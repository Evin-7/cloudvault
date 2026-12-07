package dev.cloudvault.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sap_connections")
public class SapConnection extends PanacheEntityBase {
    @Id public UUID id;
    @Column(name = "organization_id", nullable = false, unique = true) public UUID organizationId;
    @Column(nullable = false, length = 24) public String mode;
    @Column(length = 500) public String endpoint;
    @Column(name = "auth_type", nullable = false, length = 32) public String authType;
    @Column(name = "credentials_ciphertext", columnDefinition = "text") public String credentialsCiphertext;
    @Column(name = "connection_status", nullable = false, length = 24) public String connectionStatus = "NOT_TESTED";
    @Column(name = "last_tested_at") public Instant lastTestedAt;
    @Column(name = "last_error", length = 240) public String lastError;
    @Column(name = "updated_at", nullable = false) public Instant updatedAt = Instant.now();
}
