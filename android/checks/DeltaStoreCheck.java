package com.rignin.game;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** JDK 21 integration check. Only the APK assets and Pages transport are simulated. */
public final class DeltaStoreCheck implements DeltaStore.Source {
    private static final String CHANNEL = MobileRelease.CHANNEL + "/";
    private final File root;
    private final KeyPair keys;
    private final List<String> downloads = new ArrayList<>();
    private Map<String, String> remote;
    private final Map<String, String> apk;
    private boolean cancelled;
    private boolean offline;

    private DeltaStoreCheck(Path dir) throws Exception {
        root = dir.toFile();
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        keys = generator.generateKeyPair();
        apk = release(1, Map.of("old.txt", "old"));
    }

    private static byte[] bytes(String text) { return text.getBytes(StandardCharsets.UTF_8); }

    private static String hash(String text) throws GeneralSecurityException {
        return MobileRelease.hex(MessageDigest.getInstance("SHA-256").digest(bytes(text)));
    }

    private Map<String, String> release(int number, Map<String, String> extras) throws Exception {
        Map<String, String> files = new java.util.TreeMap<>(extras);
        files.put("index.html", "build " + number);
        files.put("vendor/capacitor.js", "bridge");
        files.put("assets/keep.png", "static bytes");
        StringBuilder list = new StringBuilder();
        for (var row : files.entrySet()) {
            list.append(hash(row.getValue())).append(' ').append(bytes(row.getValue()).length)
                .append(' ').append(row.getKey()).append('\n');
        }
        String header = MobileRelease.CHANNEL + " " + (1800000000 + number) + " " + "a".repeat(40) + " " + hash(list.toString());
        Signature signature = Signature.getInstance("SHA256withECDSA");
        signature.initSign(keys.getPrivate());
        signature.update(bytes(header));
        String dir = number == 1 ? "app-start/" : CHANNEL;
        files.put(dir + "files.txt", list.toString());
        files.put(dir + "latest.txt", number == 1 ? header : header + "\n" + MobileRelease.hex(signature.sign()));
        if (number != 1) files.put(dir + "entry.bin", files.remove("index.html"));
        return files;
    }

    public InputStream embedded(String path) { return new ByteArrayInputStream(bytes(apk.get(path))); }

    public InputStream fetch(String path, String version) throws IOException {
        if (offline) throw new IOException("Offline");
        downloads.add(path);
        return new ByteArrayInputStream(bytes(remote.get(path)));
    }

    public boolean link(File existing, File target) {
        if (existing.getName().equals("capacitor.js")) return false; // exercise the copy fallback
        try { Files.createLink(target.toPath(), existing.toPath()); return true; }
        catch (IOException e) { throw new AssertionError(e); }
    }

    public void replace(File pending, File target) throws IOException {
        Files.move(pending.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }

    public boolean cancelled() { return cancelled; }
    public void progress(long done, long total) { check(done <= total); }
    private static void check(boolean valid) { if (!valid) throw new AssertionError(); }

    private DeltaStore boot() throws IOException {
        downloads.clear();
        return new DeltaStore(root, this, MobileRelease.hex(keys.getPublic().getEncoded()));
    }

    private void reject(File expected) throws Exception {
        DeltaStore store = boot();
        try { store.prepare(); throw new AssertionError("Accepted invalid update"); }
        catch (IOException | GeneralSecurityException error) {
            check(java.util.Objects.equals(store.open(false), expected));
        }
    }

    private void exercise() throws Exception {
        remote = release(2, Map.of("new.txt", "new"));
        for (String path : List.of(CHANNEL + "latest.txt", CHANNEL + "files.txt", "new.txt")) {
            String original = remote.get(path);
            remote.put(path, path.endsWith("latest.txt") ? original.replace("1800000002", "1800000003") : "bad");
            reject(null);
            remote.put(path, original);
        }
        cancelled = true;
        reject(null);
        cancelled = false;
        DeltaStore first = boot();
        check(first.prepare());
        check(downloads.equals(List.of(CHANNEL + "latest.txt", CHANNEL + "files.txt", CHANNEL + "entry.bin", "new.txt")));
        File good = first.open(true);
        check(!new File(good, "old.txt").exists());
        first.ready();
        check(!boot().prepare() && downloads.size() == 1);
        offline = true;
        reject(good);
        offline = false;
        remote = release(3, Map.of("new.txt", "new"));
        DeltaStore trial = boot();
        check(trial.prepare() && downloads.equals(List.of(CHANNEL + "latest.txt", CHANNEL + "files.txt", CHANNEL + "entry.bin")));
        File unconfirmed = trial.open(true);
        // A cold restart before the first render must select the last confirmed build.
        DeltaStore recovery = boot();
        check(!recovery.prepare() && good.equals(recovery.open(false)));
        recovery.ready();
        check(!unconfirmed.exists() && new File(good, "assets/keep.png").isFile());
        remote = release(4, Map.of("new.txt", "modified"));
        DeltaStore fixed = boot();
        check(fixed.prepare() && downloads.contains("new.txt"));
        File next = fixed.open(true);
        fixed.ready();
        check(!good.exists() && next.equals(boot().activePath()));
        check("modified".equals(Files.readString(next.toPath().resolve("new.txt"))));
        remote = release(2, Map.of());
        check(!boot().prepare() && downloads.size() == 1);
        System.out.println("Android delta, tamper, interruption, recovery and downgrade checks passed");
    }

    public static void main(String[] args) throws Exception {
        Path dir = Files.createTempDirectory("rignin-update-");
        try { new DeltaStoreCheck(dir).exercise(); }
        finally {
            try (var paths = Files.walk(dir)) {
                for (Path path : paths.sorted(java.util.Comparator.reverseOrder()).toList()) Files.delete(path);
            }
        }
    }
}
