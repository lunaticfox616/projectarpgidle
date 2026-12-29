package com.rignin.game;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Map;

/** One launch at a time. A release is immutable after staging. Only ready() advances current.
 * No save files, WebView storage or network addresses are exposed to a downloaded game. */
final class DeltaStore {
    interface Source {
        InputStream embedded(String path) throws IOException;
        InputStream fetch(String path, String version) throws IOException;
        boolean link(File existing, File target);
        void replace(File pending, File target) throws IOException;
        boolean cancelled();
        void progress(long done, long total);
    }

    private final File root;
    private final Source source;
    private final MobileRelease builtin;
    private final String key;
    private final byte[] buffer = new byte[65536];
    private MobileRelease active;
    private MobileRelease candidate;
    private String failed;
    private long completed;
    private long total;
    private long lastPercent = -1;

    DeltaStore(File root, Source source, String publicKey) throws IOException {
        this.root = root;
        this.source = source;
        this.key = publicKey;
        mkdir(root);
        builtin = MobileRelease.bundled(source.embedded("app-start/latest.txt"));
        active = builtin;
        File current = new File(root, "current");
        if (current.isFile()) {
            MobileRelease saved = MobileRelease.bundled(new FileInputStream(current));
            if (saved.epoch > builtin.epoch && new File(web(saved), "index.html").isFile()) active = saved;
        }
        File trial = new File(root, "trial");
        // Killed before startup acknowledgement: do not re-enter that version on the next launch.
        if (trial.isFile()) failed = MobileRelease.bundled(new FileInputStream(trial)).id;
    }

    private File folder(MobileRelease version) { return new File(root, version.id); }
    private File web(MobileRelease version) { return new File(folder(version), "web"); }
    File activePath() { return active == builtin ? null : web(active); }

    boolean prepare() throws IOException, GeneralSecurityException {
        MobileRelease next = MobileRelease.signed(source.fetch(MobileRelease.CHANNEL + "/latest.txt", ""), key);
        if (next.epoch <= active.epoch || next.id.equals(active.id) || next.id.equals(failed)) return false;
        checkCancelled();
        byte[] list = MobileRelease.read(source.fetch(MobileRelease.CHANNEL + "/files.txt", next.id), 4 << 20);
        Map<String, MobileRelease.Entry> wanted = next.entries(list);
        InputStream base = active == builtin ? source.embedded("app-start/files.txt") : new FileInputStream(new File(folder(active), "files.txt"));
        Map<String, MobileRelease.Entry> current = active.entries(MobileRelease.read(base, 4 << 20));
        if (!wanted.get("vendor/capacitor.js").hash.equals(current.get("vendor/capacitor.js").hash)) {
            throw new IOException("An updated native bridge requires an APK");
        }
        cleanInactive();
        mkdir(web(next));
        try {
            for (MobileRelease.Entry entry : wanted.values()) total += entry.size;
            for (Map.Entry<String, MobileRelease.Entry> row : wanted.entrySet()) {
                checkCancelled();
                String name = row.getKey();
                stage(next, name, row.getValue(), current.get(name));
            }
            write(new File(folder(next), "files.txt"), list);
            checkCancelled();
            candidate = next;
            return true;
        } finally {
            if (candidate == null) remove(folder(next));
        }
    }

    private void stage(MobileRelease next, String name, MobileRelease.Entry desired, MobileRelease.Entry previous)
        throws IOException, GeneralSecurityException {
        File target = new File(web(next), name);
        mkdir(target.getParentFile());
        boolean reuse = previous != null && previous.hash.equals(desired.hash) && previous.size == desired.size;
        if (reuse && active != builtin) {
            File old = new File(web(active), name);
            if (old.isFile() && old.length() == desired.size && source.link(old, target)) {
                progress(desired.size);
                return;
            }
            if (old.isFile()) {
                copy(new FileInputStream(old), target, desired);
                return;
            }
        }
        if (reuse && active == builtin) {
            copy(source.embedded(name), target, desired);
            return;
        }
        String remote = name.equals("index.html") ? MobileRelease.CHANNEL + "/entry.bin" : name;
        copy(source.fetch(remote, desired.hash), target, desired);
    }

    private void copy(InputStream input, File target, MobileRelease.Entry entry) throws IOException, GeneralSecurityException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        int size = 0;
        try (InputStream in = input; FileOutputStream out = new FileOutputStream(target)) {
            for (int n; (n = in.read(buffer)) != -1;) {
                checkCancelled();
                size += n;
                if (size > entry.size) throw new IOException("Long file: " + target.getName());
                digest.update(buffer, 0, n);
                out.write(buffer, 0, n);
                progress(n);
            }
        }
        if (size != entry.size || !entry.hash.equals(MobileRelease.hex(digest.digest()))) {
            throw new IOException("Invalid content: " + target.getName());
        }
    }

    private void progress(int size) {
        completed += size;
        long percent = 100 * completed / Math.max(1, total);
        if (percent == lastPercent) return;
        lastPercent = percent;
        source.progress(completed, total);
    }

    private void checkCancelled() throws IOException {
        if (source.cancelled()) throw new IOException("Update cancelled");
    }

    File open(boolean apply) throws IOException {
        MobileRelease next = candidate;
        candidate = null;
        if (apply && next != null && !source.cancelled()) {
            marker("trial", next);
            candidate = next;
            return web(next);
        }
        return activePath();
    }

    void ready() throws IOException {
        if (candidate != null) {
            marker("current", candidate);
            active = candidate;
            candidate = null;
        }
        // Also reclaim abandoned downloads after a skipped or failed trial.
        cleanInactive();
    }

    private void marker(String name, MobileRelease version) throws IOException {
        File pending = new File(root, name + ".tmp");
        write(pending, version.header.getBytes(StandardCharsets.UTF_8));
        source.replace(pending, new File(root, name));
    }

    private static void write(File file, byte[] bytes) throws IOException {
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
            out.getFD().sync();
        }
    }

    private static void mkdir(File dir) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create release directory");
    }

    private void cleanInactive() throws IOException {
        File[] dirs = root.listFiles();
        if (dirs == null) throw new IOException("Cannot inspect update storage");
        for (File dir : dirs) {
            if (dir.getName().matches("[a-f0-9]{64}") && !dir.getName().equals(active.id)) remove(dir);
        }
    }

    private static void remove(File file) throws IOException {
        File[] files = file.listFiles();
        if (files != null) for (File child : files) remove(child);
        if (!file.delete() && file.exists()) throw new IOException("Cannot remove stale release");
    }
}
