package io.github.sairus95.lotcheck.systeme;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * Requêtes OpenStreetMap (Overpass) depuis le téléphone, hors du navigateur intégré.
 * Depuis juin 2026, overpass-api.de refuse (HTTP 406) les requêtes sans User-Agent propre
 * à l'application ou sans Referer : on envoie les deux, et on essaie trois serveurs.
 */
public final class Overpass {
    private Overpass() {}

    public static final String[] SERVERS = {
        "https://overpass-api.de/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter"
    };
    static final String REFERER = "https://sairus95.github.io/alerte-panier/";

    public static String userAgent(Context c) {
        String v = "?";
        try { v = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { /* inconnue */ }
        return "LotCheck/" + v + " (Android; https://github.com/sairus95/alerte-panier)";
    }

    /** Envoie la requête au premier serveur qui répond. Erreur : détail de chaque serveur. */
    public static String query(Context c, String ql) throws Exception {
        byte[] body = ("data=" + URLEncoder.encode(ql, "UTF-8")).getBytes(StandardCharsets.UTF_8);
        String ua = userAgent(c);
        StringBuilder errors = new StringBuilder();
        for (String ep : SERVERS) {
            HttpURLConnection h = null;
            String host = new URL(ep).getHost();
            try {
                h = (HttpURLConnection) new URL(ep).openConnection();
                h.setConnectTimeout(12000);
                h.setReadTimeout(35000);
                h.setRequestMethod("POST");
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
                h.setRequestProperty("Accept", "application/json, */*;q=0.5");
                h.setRequestProperty("User-Agent", ua);
                h.setRequestProperty("Referer", REFERER);
                try (OutputStream os = h.getOutputStream()) { os.write(body); }
                int code = h.getResponseCode();
                if (code != 200) throw new IllegalStateException("HTTP " + code);
                String json = read(h.getInputStream());
                if (!json.trim().startsWith("{")) throw new IllegalStateException("réponse illisible");
                return json;
            } catch (Exception e) {
                if (errors.length() > 0) errors.append(" ; ");
                errors.append(host).append(" : ").append(e instanceof java.net.SocketTimeoutException ? "délai dépassé"
                    : e instanceof java.net.UnknownHostException ? "pas de connexion" : String.valueOf(e.getMessage()));
            } finally {
                if (h != null) h.disconnect();
            }
        }
        throw new IllegalStateException(errors.toString());
    }

    static String read(InputStream in) throws Exception {
        try (InputStream i = in; ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = i.read(buf)) > 0) o.write(buf, 0, n);
            return o.toString("UTF-8");
        }
    }
}
