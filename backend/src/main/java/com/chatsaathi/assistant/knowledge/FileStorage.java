package com.chatsaathi.assistant.knowledge;

import com.chatsaathi.assistant.common.AppProperties;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

/**
 * Local-disk storage for uploaded knowledge files (mounted Docker volume).
 * Swap for DigitalOcean Spaces / S3 by reimplementing these three methods.
 */
@Component
public class FileStorage {
    private final Path root;

    public FileStorage(AppProperties properties) {
        this.root = Path.of(properties.storage().localDir()).toAbsolutePath().normalize();
    }

    public String save(UUID tenantId, UUID documentId, String extension, byte[] data) {
        String key = tenantId + "/" + documentId + "." + extension;
        Path target = resolve(key);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, data);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return key;
    }

    public byte[] read(String key) {
        try {
            return Files.readAllBytes(resolve(key));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public void delete(String key) {
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Removes every file stored for a business (used when the business deletes its account). */
    public void deleteTenant(UUID tenantId) {
        Path dir = resolve(tenantId.toString());
        if (!Files.isDirectory(dir)) return;
        try (var paths = Files.walk(dir)) {
            for (Path p : paths.sorted(java.util.Comparator.reverseOrder()).toList()) Files.deleteIfExists(p);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Path resolve(String key) {
        Path p = root.resolve(key).normalize();
        if (!p.startsWith(root)) throw new IllegalArgumentException("Invalid storage key");
        return p;
    }
}
