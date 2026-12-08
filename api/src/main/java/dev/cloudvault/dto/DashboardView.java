package dev.cloudvault.dto;

import java.util.List;

public record DashboardView(long totalDocuments, long activeDocuments, long archivedDocuments, long storageUsedBytes,
                           long storageLimitBytes, long totalUsers, List<DocumentView> recentDocuments,
                           List<MonthlyUploads> monthlyUploads, List<CategoryCount> categoryCounts, List<FileTypeCount> fileTypeCounts) {
    public record MonthlyUploads(String yearMonth, String month, long count) {}
    public record CategoryCount(String name, long count) {}
    public record FileTypeCount(String name, long count) {}
}
