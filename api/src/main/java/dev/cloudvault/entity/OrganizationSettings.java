package dev.cloudvault.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.MapsId;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "application_settings")
public class OrganizationSettings extends PanacheEntityBase {
    @Id public UUID id;
    @MapsId @OneToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "organization_id") public Organization organization;
    @Column(name = "storage_limit_bytes", nullable = false) public long storageLimitBytes = 1_073_741_824L;
    @Column(nullable = false, length = 12) public String theme = "LIGHT";
    @Column(name = "notifications_enabled", nullable = false) public boolean notificationsEnabled = true;
    @Column(name = "updated_at", nullable = false) public Instant updatedAt = Instant.now();
}
