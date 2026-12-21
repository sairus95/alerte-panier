package io.github.sairus95.lotcheck.systeme;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Mise à jour en un geste : télécharge l'APK de la release GitHub dans le cache de l'application,
 * vérifie qu'il s'agit bien d’Alerte Panier en version plus récente, puis ouvre l'installateur d'Android
 * (qui demande toujours une confirmation hors Play Store, et exige la même clé de signature).
 */
public final class Updater {
    private Updater() {}

    /** Seuls les APK des releases du dépôt sont acceptés (GitHub redirige ensuite vers son stockage). */
    public static final String PREFIX = "https://github.com/sairus95/alerte-panier/releases/download/";

    public interface Progress { void on(long loaded, long total); }

    public static final class Refused extends Exception {
        private static final long serialVersionUID = 1L;
        public final String code;
        Refused(String msg, String code) { super(msg); this.code = code; }
    }

    public static boolean allowed(String url) {
        return url != null && url.startsWith(PREFIX) && url.endsWith(".apk") && !url.contains("..");
    }

    /** Autorisation « Installer des applications inconnues » accordée à Alerte Panier (Android 8+). */
    public static boolean canInstall(Context c) {
        return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls();
    }

    @SuppressWarnings("deprecation")
    static long versionCode(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    /** Télécharge, vérifie et ouvre l'installateur. Renvoie la version téléchargée. Hors du fil principal. */
    public static String run(Context c, String url, Progress progress) throws Exception {
        if (!allowed(url)) throw new Refused("Lien de mise à jour refusé", "URL");
        File dir = new File(c.getCacheDir(), "maj");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IllegalStateException("Stockage indisponible");
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) //noinspection ResultOfMethodCallIgnored
            f.delete();
        File apk = new File(dir, "LotCheck.apk");
        download(c, url, apk, progress);

        PackageManager pm = c.getPackageManager();
        PackageInfo got = pm.getPackageArchiveInfo(apk.getPath(), 0);
        if (got == null || !c.getPackageName().equals(got.packageName)) {
            //noinspection ResultOfMethodCallIgnored
            apk.delete();
            throw new Refused("Le fichier téléchargé n'est pas Alerte Panier", "FILE");
        }
        PackageInfo cur = pm.getPackageInfo(c.getPackageName(), 0);
        if (versionCode(got) <= versionCode(cur)) throw new Refused("Cette version est déjà installée", "SAME");

        Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
        return got.versionName;
    }

    private static void download(Context c, String url, File out, Progress progress) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setInstanceFollowRedirects(true); // github.com → stockage des releases (https → https)
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setRequestProperty("User-Agent", Overpass.userAgent(c));
            int code = h.getResponseCode();
            if (code != 200) throw new IllegalStateException("Téléchargement impossible (HTTP " + code + ")");
            long total = h.getContentLengthLong(), loaded = 0, last = 0;
            try (InputStream in = h.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                byte[] buf = new byte[32768];
                int n;
                while ((n = in.read(buf)) > 0) {
                    os.write(buf, 0, n);
                    loaded += n;
                    if (progress != null && loaded - last > 150_000) { last = loaded; progress.on(loaded, total); }
                }
            }
            if (total > 0 && loaded != total) throw new IllegalStateException("Téléchargement interrompu");
            if (progress != null) progress.on(loaded, total > 0 ? total : loaded);
        } finally {
            h.disconnect();
        }
    }
}
