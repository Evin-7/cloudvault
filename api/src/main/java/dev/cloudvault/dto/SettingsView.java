package dev.cloudvault.dto;

public record SettingsView(String organizationName, String theme, long storageLimitBytes, boolean notificationsEnabled) {}
