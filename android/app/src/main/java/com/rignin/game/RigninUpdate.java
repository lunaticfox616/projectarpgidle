package com.rignin.game;

import android.content.res.AssetManager;
import android.system.ErrnoException;
import android.system.Os;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

/** Only the APK launcher can start a transaction. Never replace a running hunt or settlement. */
@CapacitorPlugin(name = "RigninUpdate")
public class RigninUpdate extends Plugin implements DeltaStore.Source {
    private static final String TAG = "RigninUpdate";
    private static final String ORIGIN = "https://lunaticfox616.github.io/projectarpgidle/";
    private static final ExecutorService DISK = Executors.newSingleThreadExecutor();
    private volatile boolean cancelled;
    private volatile boolean destroyed;
    private boolean started;
    private boolean opened;
    private DeltaStore store;

    @Override
    public void load() {
        // Even if the launcher's script fails before contacting the bridge, open the installed game.
        bridge.getWebView().postDelayed(() -> fallback(true), 12000);
    }

    private synchronized void fallback(boolean beforePrepare) {
        if (destroyed || opened || (beforePrepare && started)) return;
        Log.w(TAG, "Launcher did not respond, opening installed version");
        opened = true;
        DISK.execute(() -> {
            if (store == null) {
                try {
                    store = installed();
                } catch (IOException error) {
                    Log.w(TAG, "Cannot find cached release", error);
                }
            }
            launch(false);
        });
    }

    private DeltaStore installed() throws IOException {
        String key = new String(MobileRelease.read(getContext().getAssets().open("ota-key.txt"), 512),
            StandardCharsets.US_ASCII).trim();
        return new DeltaStore(new File(getContext().getNoBackupFilesDir(), MobileRelease.CHANNEL), this, key);
    }

    @PluginMethod
    public synchronized void prepare(PluginCall call) {
        if (started || opened) {
            call.reject("Update check already finished");
            return;
        }
        started = true;
        DISK.execute(() -> {
            try {
                store = installed();
                boolean available = store.prepare();
                JSObject result = new JSObject();
                result.put("available", available);
                call.resolve(result);
            } catch (IOException | GeneralSecurityException | RuntimeException error) {
                Log.w(TAG, "Keeping installed content", error);
                call.reject("Update unavailable");
            } finally {
                if (!destroyed) bridge.getWebView().postDelayed(() -> fallback(false), 15000);
            }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        call.resolve();
    }

    @PluginMethod
    public synchronized void open(PluginCall call) {
        if (opened) { call.reject("Already opened"); return; }
        opened = true;
        boolean apply = Boolean.TRUE.equals(call.getBoolean("apply"));
        call.resolve();
        DISK.execute(() -> launch(apply));
    }

    private void launch(boolean apply) {
        if (destroyed) return;
        File target = null;
        if (store != null) {
            try {
                target = store.open(apply);
            } catch (IOException error) {
                Log.w(TAG, "Could not start trial", error);
                target = store.activePath();
            }
        }
        File selected = target;
        getActivity().runOnUiThread(() -> {
            if (destroyed) return;
            if (selected == null) bridge.setServerAssetPath("public");
            else bridge.setServerBasePath(selected.getAbsolutePath());
        });
    }

    @PluginMethod
    public synchronized void ready(PluginCall call) {
        if (!opened) { call.reject("Not running a game"); return; }
        DISK.execute(() -> {
            try {
                if (store != null && !destroyed) store.ready();
                call.resolve();
            } catch (IOException error) {
                Log.e(TAG, "Could not confirm game startup", error);
                call.reject("Unable to confirm release");
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        destroyed = true;
        cancelled = true;
    }

    @Override
    public InputStream embedded(String path) throws IOException {
        return getContext().getAssets().open("public/" + path, AssetManager.ACCESS_STREAMING);
    }

    @Override
    public InputStream fetch(String path, String version) throws IOException {
        if (cancelled) throw new IOException("Cancelled");
        String query = version.isEmpty() ? Long.toString(System.currentTimeMillis()) : version;
        URL url = new URL(ORIGIN + path.replace(" ", "%20") + "?v=" + query);
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(3500);
        connection.setReadTimeout(6500);
        int status = connection.getResponseCode();
        if (status != 200) {
            connection.disconnect();
            throw new IOException("Patch HTTP " + status);
        }
        return connection.getInputStream();
    }

    @Override
    public boolean link(File existing, File target) {
        try {
            Os.link(existing.getPath(), target.getPath());
            return true;
        } catch (ErrnoException unsupported) {
            Log.d(TAG, "Reusing file by copy", unsupported);
            return false;
        }
    }

    @Override public boolean cancelled() { return cancelled; }

    @Override
    public void replace(File pending, File target) throws IOException {
        try {
            Os.rename(pending.getPath(), target.getPath());
        } catch (ErrnoException error) {
            throw new IOException("Cannot commit " + target.getName(), error);
        }
    }

    @Override
    public void progress(long done, long total) {
        JSObject state = new JSObject();
        state.put("done", done);
        state.put("total", total);
        notifyListeners("progress", state);
    }
}
