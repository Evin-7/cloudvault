package dev.cloudvault.storage;

import java.io.OutputStream;
import java.nio.file.Path;

public interface ObjectStorage {
    void put(String key, Path file, String contentType, String checksum);
    void copy(String sourceKey, String targetKey);
    void download(String key, OutputStream output);
    void delete(String key);
    String presignedDownloadUrl(String key, String fileName, int expiresSeconds);
}
