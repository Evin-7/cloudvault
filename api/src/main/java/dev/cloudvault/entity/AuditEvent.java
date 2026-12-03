package dev.cloudvault.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "audit_logs")
public class AuditEvent extends PanacheEntityBase {
    @Id public UUID id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "organization_id") public Organization organization;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "actor_id") public UserAccount actor;
    @Column(name = "actor_name", nullable = false, length = 120) public String actorName;
    @Column(nullable = false, length = 80) public String action;
    @Column(name = "entity_type", nullable = false, length = 40) public String entityType;
    @Column(name = "entity_id") public UUID entityId;
    @Column(name = "entity_name", length = 240) public String entityName;
    @Column(nullable = false, length = 20) public String outcome;
    @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
}
