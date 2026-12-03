package dev.cloudvault.storage;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.health.HealthCheck;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.eclipse.microprofile.health.Readiness;

@Readiness
@ApplicationScoped
public class ObjectStorageHealthCheck implements HealthCheck {
    @Inject S3ObjectStorage storage;

    @Override
    public HealthCheckResponse call() {
        try {
            storage.check();
            return HealthCheckResponse.named("private-object-storage").up().build();
        } catch (RuntimeException error) {
            return HealthCheckResponse.named("private-object-storage").down().build();
        }
    }
}
