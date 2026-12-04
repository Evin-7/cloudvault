package dev.cloudvault.storage;

import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import java.util.Map;

@ApplicationScoped
public class UploadValidator {
    private static final long FALLBACK_MAX_BYTES = 25L * 1024 * 1024;
    @ConfigProperty(name = "cloudvault.storage.max-file-size", defaultValue = "26214400") long maxBytes;

    public UploadMetadata inspect(FileUpload upload) {
        if (upload == null || upload.uploadedFile() == null) throw invalid(Response.Status.BAD_REQUEST, "Choose a file to upload.", "Choose a file.");
        long size = upload.size();
        if (size <= 0) throw invalid(Response.Status.BAD_REQUEST, "The file is empty.", "Choose a non-empty file.");
        if (size > Math.min(maxBytes, FALLBACK_MAX_BYTES)) throw invalid(Response.Status.REQUEST_ENTITY_TOO_LARGE, "Files must be 25 MB or smaller.", "Choose a file no larger than 25 MB.");
        String fileName = sanitizeName(upload.fileName());
        String extension = extension(fileName);
        try {
            byte[] header = new byte[16];
            try (InputStream stream = java.nio.file.Files.newInputStream(upload.uploadedFile())) { if (stream.read(header) < 1) throw invalid(Response.Status.BAD_REQUEST, "The uploaded file could not be read.", "The file could not be read."); }
            String contentType = detect(extension, header, upload.uploadedFile());
            return new UploadMetadata(fileName, contentType, size, checksum(upload.uploadedFile()));
        } catch (java.io.IOException error) {
            throw invalid(Response.Status.BAD_REQUEST, "The uploaded file could not be validated.", "The file could not be validated.");
        }
    }

    private static String detect(String extension, byte[] h, java.nio.file.Path file) throws java.io.IOException {
        if (extension.equals("pdf") && starts(h, new int[]{0x25, 0x50, 0x44, 0x46, 0x2d})) return "application/pdf";
        if ((extension.equals("jpg") || extension.equals("jpeg")) && starts(h, new int[]{0xff, 0xd8, 0xff})) return "image/jpeg";
        if (extension.equals("png") && starts(h, new int[]{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a})) return "image/png";
        if (extension.equals("gif") && (ascii(h, "GIF87a") || ascii(h, "GIF89a"))) return "image/gif";
        if (extension.equals("webp") && ascii(h, "RIFF") && new String(h, 8, 4, StandardCharsets.US_ASCII).equals("WEBP")) return "image/webp";
        if (extension.equals("docx") || extension.equals("xlsx") || extension.equals("pptx")) {
            if (!starts(h, new int[]{0x50, 0x4b, 0x03, 0x04}) || !validOfficeZip(file, extension)) throw invalid(Response.Status.UNSUPPORTED_MEDIA_TYPE, "The office document is not a valid Office Open XML file.", "Choose a valid Office Open XML document.");
            return switch (extension) { case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"; case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; default -> "application/vnd.openxmlformats-officedocument.presentationml.presentation"; };
        }
        if (extension.equals("txt") || extension.equals("md") || extension.equals("csv") || extension.equals("log")) {
            if (contains(h, (byte) 0)) throw invalid(Response.Status.UNSUPPORTED_MEDIA_TYPE, "This text file contains binary data.", "Choose a valid text file.");
            return extension.equals("csv") ? "text/csv" : "text/plain";
        }
        throw invalid(Response.Status.UNSUPPORTED_MEDIA_TYPE, "Allowed files: PDF, PNG, JPEG, GIF, WebP, text, CSV, and Office Open XML.", "Choose a supported file type.");
    }

    private static boolean validOfficeZip(java.nio.file.Path path, String extension) throws java.io.IOException {
        String expected = switch (extension) { case "docx" -> "word/document.xml"; case "xlsx" -> "xl/workbook.xml"; default -> "ppt/presentation.xml"; };
        long expanded = 0; int count = 0; boolean contentTypes = false; boolean document = false;
        try (ZipFile zip = new ZipFile(path.toFile())) {
            var entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement(); count++;
                if (count > 1000) return false;
                if (entry.getSize() > 0) expanded += entry.getSize();
                if (expanded > 100L * 1024 * 1024) return false;
                if (entry.getName().equals("[Content_Types].xml")) contentTypes = true;
                if (entry.getName().equals(expected)) document = true;
            }
        }
        return contentTypes && document;
    }

    private static String checksum(java.nio.file.Path file) throws java.io.IOException {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream input = java.nio.file.Files.newInputStream(file)) { byte[] buffer = new byte[8192]; int read; while ((read = input.read(buffer)) >= 0) digest.update(buffer, 0, read); }
            return HexFormat.of().formatHex(digest.digest());
        } catch (java.security.NoSuchAlgorithmException error) { throw new IllegalStateException("SHA-256 is unavailable", error); }
    }

    private static String sanitizeName(String value) {
        if (value == null || value.isBlank()) throw invalid(Response.Status.BAD_REQUEST, "File name is required.", "A file name is required.");
        String normalized = java.text.Normalizer.normalize(value, java.text.Normalizer.Form.NFC);
        normalized = normalized.replace('\\', '/');
        normalized = normalized.substring(normalized.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}]", "").trim();
        normalized = normalized.replaceAll("[^\\p{L}\\p{N} ._()\\-]", "_");
        if (normalized.isBlank() || normalized.equals(".") || normalized.equals("..")) throw invalid(Response.Status.BAD_REQUEST, "File name is not valid.", "Choose a valid file name.");
        if (normalized.length() > 240) throw invalid(Response.Status.BAD_REQUEST, "File names must be 240 characters or fewer.", "Use a file name with 240 characters or fewer.");
        return normalized;
    }
    private static ApiException invalid(Response.Status status, String message, String fieldMessage) {
        return new ApiException(status, message, Map.of("file", fieldMessage));
    }
    private static String extension(String fileName) { int dot = fileName.lastIndexOf('.'); return dot < 0 ? "" : fileName.substring(dot + 1).toLowerCase(Locale.ROOT); }
    private static boolean starts(byte[] actual, int[] expected) { if (actual.length < expected.length) return false; for (int i = 0; i < expected.length; i++) if ((actual[i] & 0xff) != expected[i]) return false; return true; }
    private static boolean ascii(byte[] actual, String expected) { return actual.length >= expected.length() && new String(actual, 0, expected.length(), StandardCharsets.US_ASCII).equals(expected); }
    private static boolean contains(byte[] actual, byte value) { for (byte item : actual) if (item == value) return true; return false; }
}
