package dev.cloudvault.storage;

public record UploadMetadata(String fileName, String contentType, long size, String sha256) {}
