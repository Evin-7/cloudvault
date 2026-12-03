package dev.cloudvault.storage;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import java.io.OutputStream;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.core.sync.ResponseTransformer;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.BucketAlreadyExistsException;
import software.amazon.awssdk.services.s3.model.BucketAlreadyOwnedByYouException;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.CopyObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

@ApplicationScoped
public class S3ObjectStorage implements ObjectStorage {
    private static final Logger LOG = Logger.getLogger(S3ObjectStorage.class);
    @ConfigProperty(name = "cloudvault.storage.provider", defaultValue = "s3") String provider;
    @ConfigProperty(name = "cloudvault.storage.endpoint", defaultValue = "unset") String endpoint;
    @ConfigProperty(name = "cloudvault.storage.region", defaultValue = "us-east-1") String region;
    @ConfigProperty(name = "cloudvault.storage.bucket", defaultValue = "cloudvault-documents") String bucket;
    @ConfigProperty(name = "cloudvault.storage.path-style-access", defaultValue = "true") boolean pathStyle;
    @ConfigProperty(name = "cloudvault.storage.access-key", defaultValue = "") String accessKey;
    @ConfigProperty(name = "cloudvault.storage.secret-key", defaultValue = "") String secretKey;
    private S3Client client;
    private S3Presigner presigner;

    @PostConstruct
    void initialize() {
        boolean hasAccessKey = !accessKey.isBlank() && !"unset".equals(accessKey);
        boolean hasSecretKey = !secretKey.isBlank() && !"unset".equals(secretKey);
        if (hasAccessKey != hasSecretKey) throw new IllegalStateException("Both S3 access key and secret key must be configured together");
        if (("minio".equalsIgnoreCase(provider) || "seaweedfs".equalsIgnoreCase(provider)) && !hasAccessKey) {
            throw new IllegalStateException(provider + " requires S3_ACCESS_KEY and S3_SECRET_KEY");
        }
        if (!"minio".equalsIgnoreCase(provider) && !"seaweedfs".equalsIgnoreCase(provider) && !"s3".equalsIgnoreCase(provider)) {
            throw new IllegalStateException("STORAGE_PROVIDER must be minio, seaweedfs, or s3");
        }
        var credentials = hasAccessKey
                ? StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey))
                : DefaultCredentialsProvider.create();
        var s3Config = S3Configuration.builder().pathStyleAccessEnabled(pathStyle).build();
        var builder = S3Client.builder().region(Region.of(region)).credentialsProvider(credentials).serviceConfiguration(s3Config);
        var signerBuilder = S3Presigner.builder().region(Region.of(region)).credentialsProvider(credentials).serviceConfiguration(s3Config);
        if (endpoint != null && !endpoint.isBlank() && !"unset".equalsIgnoreCase(endpoint)) {
            var uri = java.net.URI.create(endpoint);
            builder.endpointOverride(uri); signerBuilder.endpointOverride(uri);
        }
        client = builder.build(); presigner = signerBuilder.build();
    }

    public void ensureBucket() {
        try { client.headBucket(HeadBucketRequest.builder().bucket(bucket).build()); }
        catch (S3Exception error) {
            if (error.statusCode() != 404) throw error;
            try { client.createBucket(CreateBucketRequest.builder().bucket(bucket).build()); }
            catch (BucketAlreadyExistsException | BucketAlreadyOwnedByYouException ignored) { LOG.debug("Storage bucket already exists"); }
        }
        LOG.infof("Private object storage ready for bucket %s", bucket);
    }

    public void check() {
        client.headBucket(HeadBucketRequest.builder().bucket(bucket).build());
    }

    @Override public void put(String key, Path file, String contentType, String checksum) {
        client.putObject(PutObjectRequest.builder().bucket(bucket).key(key).contentType(contentType)
                .metadata(Map.of("sha256", checksum)).build(), RequestBody.fromFile(file));
    }

    @Override public void copy(String sourceKey, String targetKey) {
        client.copyObject(CopyObjectRequest.builder().sourceBucket(bucket).sourceKey(sourceKey).destinationBucket(bucket).destinationKey(targetKey).build());
    }

    @Override public void download(String key, OutputStream output) {
        try { client.getObject(GetObjectRequest.builder().bucket(bucket).key(key).build(), ResponseTransformer.toOutputStream(output)); }
        catch (NoSuchKeyException error) { throw error; }
    }

    @Override public void delete(String key) { client.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build()); }

    @Override public String presignedDownloadUrl(String key, String fileName, int expiresSeconds) {
        var request = software.amazon.awssdk.services.s3.model.GetObjectRequest.builder().bucket(bucket).key(key)
                .responseContentDisposition("attachment; filename=\"" + fileName.replace("\"", "") + "\"").build();
        var signed = GetObjectPresignRequest.builder().signatureDuration(Duration.ofSeconds(Math.clamp(expiresSeconds, 30, 900))).getObjectRequest(request).build();
        return presigner.presignGetObject(signed).url().toExternalForm();
    }

    @PreDestroy void close() { if (client != null) client.close(); if (presigner != null) presigner.close(); }
}
