package dev.cloudvault.dto;

public record WorkspaceSummaryView(long storageUsedBytes, long storageLimitBytes, long trashCount, String theme) {}
