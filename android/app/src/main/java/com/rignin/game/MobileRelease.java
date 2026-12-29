package com.rignin.game;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** The signed descriptor binds a native channel, the save-build timestamp and the exact file list. */
final class MobileRelease {
    static final String CHANNEL = "android-v1";
    private static final String HEX = "0123456789abcdef";
    private static final Pattern HASH = Pattern.compile("[a-f0-9]{64}");
    private static final Pattern LENGTH = Pattern.compile("[0-9]{1,9}");
    private static final Pattern PATH = Pattern.compile("[a-zA-Z0-9_() ./-]{1,220}");
    final String header;
    final long epoch;
    final String id;

    private MobileRelease(String text) throws IOException {
        if (!text.matches(CHANNEL + " [0-9]{10} [a-f0-9]{40} [a-f0-9]{64}")) throw new IOException("Invalid version");
        header = text;
        String[] fields = text.split(" ");
        epoch = Long.parseLong(fields[1]);
        id = fields[3];
    }

    static MobileRelease bundled(InputStream input) throws IOException {
        return new MobileRelease(new String(read(input, 512), StandardCharsets.UTF_8).trim());
    }

    static MobileRelease signed(InputStream input, String key) throws IOException, GeneralSecurityException {
        String[] lines = new String(read(input, 512), StandardCharsets.UTF_8).trim().split("\n");
        if (lines.length != 2) throw new IOException("Missing signature");
        Signature signature = Signature.getInstance("SHA256withECDSA");
        signature.initVerify(KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(decode(key))));
        signature.update(lines[0].getBytes(StandardCharsets.UTF_8));
        if (!signature.verify(decode(lines[1]))) throw new GeneralSecurityException("Invalid release signature");
        return new MobileRelease(lines[0]);
    }

    static final class Entry {
        final String hash;
        final int size;
        Entry(String hash, int size) { this.hash = hash; this.size = size; }
    }

    Map<String, Entry> entries(byte[] bytes) throws IOException, GeneralSecurityException {
        if (!id.equals(hex(MessageDigest.getInstance("SHA-256").digest(bytes)))) throw new IOException("File list mismatch");
        Map<String, Entry> files = new LinkedHashMap<>();
        long total = 0;
        for (String line : new String(bytes, StandardCharsets.UTF_8).split("\n")) {
            String[] fields = line.split(" ", 3);
            if (fields.length != 3 || !HASH.matcher(fields[0]).matches() || !LENGTH.matcher(fields[1]).matches()) {
                throw new IOException("Bad file metadata");
            }
            String name = fields[2];
            if (!PATH.matcher(name).matches() || name.startsWith("/") || name.endsWith("/")
                || name.startsWith(".") || name.contains("/.") || name.contains("//") || name.startsWith("app-start/")) {
                throw new IOException("Unsafe file path");
            }
            int size = Integer.parseInt(fields[1]);
            total += size;
            if (files.size() >= 20000 || total > 1024L * 1024 * 1024 || files.put(name, new Entry(fields[0], size)) != null) {
                throw new IOException("Invalid release size or duplicate path");
            }
        }
        if (!files.containsKey("index.html") || !files.containsKey("vendor/capacitor.js")) throw new IOException("Missing entry");
        return files;
    }

    static byte[] read(InputStream source, int limit) throws IOException {
        try (InputStream in = source) {
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) != -1;) {
                if (data.size() + n > limit) throw new IOException("Oversized metadata");
                data.write(buf, 0, n);
            }
            return data.toByteArray();
        }
    }

    static String hex(byte[] bytes) {
        StringBuilder value = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) value.append(HEX.charAt((b & 255) >>> 4)).append(HEX.charAt(b & 15));
        return value.toString();
    }

    private static byte[] decode(String text) throws IOException {
        if (text.length() % 2 != 0 || !text.matches("[0-9a-f]+")) throw new IOException("Invalid signature format");
        byte[] bytes = new byte[text.length() / 2];
        for (int i = 0; i < bytes.length; i++) bytes[i] = (byte) Integer.parseInt(text.substring(i * 2, i * 2 + 2), 16);
        return bytes;
    }
}
