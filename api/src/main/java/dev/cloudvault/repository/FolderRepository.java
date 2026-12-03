package dev.cloudvault.repository;

import dev.cloudvault.entity.FolderEntity;
import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

@ApplicationScoped
public class FolderRepository implements PanacheRepositoryBase<FolderEntity, UUID> {}
