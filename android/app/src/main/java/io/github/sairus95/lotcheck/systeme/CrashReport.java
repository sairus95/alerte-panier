package io.github.sairus95.lotcheck.systeme;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Rapport du dernier arrêt d’Alerte Panier (plantage Java, ou moteur d'affichage arrêté), gardé sur le téléphone.
 * L'application le propose au lancement suivant : l'utilisateur peut le partager (aucune donnée personnelle :
 * version, modèle, Android, trace de l'erreur).
 */
public final class CrashReport {
    private CrashReport() {}

    static final String FILE = "dernier-arret.txt";
    static final int MAX = 12000;

    /** Installé par LotCheckApp pour tout le processus (application, tâches de fond, récepteurs). */
    public static void install(Context app) {
        Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        if (prev instanceof Handler) return;
        Thread.setDefaultUncaughtExceptionHandler(new Handler(app.getApplicationContext(), prev));
    }

    static final class Handler implements Thread.UncaughtExceptionHandler {
        private final Context c;
        private final Thread.UncaughtExceptionHandler prev;
        Handler(Context c, Thread.UncaughtExceptionHandler prev) { this.c = c; this.prev = prev; }

        @Override
        public void uncaughtException(Thread t, Throwable e) {
            try { write(c, "Plantage dans « " + t.getName() + " »", stack(e)); } catch (Throwable ignored) { /* rien de plus à faire */ }
            if (prev != null) prev.uncaughtException(t, e);
            else { android.os.Process.killProcess(android.os.Process.myPid()); System.exit(10); }
        }
    }

    public static String stack(Throwable e) {
        StringWriter w = new StringWriter();
        e.printStackTrace(new PrintWriter(w));
        return w.toString();
    }

    public static String header(Context c) {
        String v = "?";
        long code = 0;
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            v = p.versionName;
            code = Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : versionCodeOld(p);
        } catch (Exception e) { /* inconnue */ }
        String web = "?";
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                PackageInfo w = android.webkit.WebView.getCurrentWebViewPackage();
                if (w != null) web = w.packageName + " " + w.versionName;
            } catch (Throwable t) { /* inconnue */ }
        }
        return "Alerte Panier " + v + " (build " + code + ")\nAndroid " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + "), "
            + Build.MANUFACTURER + " " + Build.MODEL + "\nWebView : " + web + "\n";
    }

    @SuppressWarnings("deprecation")
    private static long versionCodeOld(PackageInfo p) { return p.versionCode; }

    public static synchronized void write(Context c, String what, String detail) {
        String date = new SimpleDateFormat("dd/MM/yyyy HH:mm:ss", Locale.FRANCE).format(new Date());
        String text = "Arrêt du " + date + "\n" + header(c) + what + "\n" + (detail == null ? "" : detail);
        if (text.length() > MAX) text = text.substring(0, MAX) + "\n…";
        try (FileOutputStream o = new FileOutputStream(new File(c.getFilesDir(), FILE))) {
            o.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) { /* stockage indisponible */ }
    }

    public static String read(Context c) {
        File f = new File(c.getFilesDir(), FILE);
        if (!f.isFile()) return "";
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) Math.min(f.length(), MAX + 100)];
            int n = 0, r;
            while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r;
            return new String(b, 0, n, StandardCharsets.UTF_8);
        } catch (Exception e) { return ""; }
    }

    public static void clear(Context c) {
        //noinspection ResultOfMethodCallIgnored
        new File(c.getFilesDir(), FILE).delete();
    }
}
