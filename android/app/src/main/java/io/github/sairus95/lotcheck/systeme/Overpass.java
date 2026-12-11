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
 * overpass-api.de refuse (HTTP 406) les requêtes sans User-Agent propre à l'application ni Referer :
 * on envoie les deux. Serveurs et lecture des réponses : OverpassRules.
 */
public final class Overpass {
    private Overpass() {}

    static final String REFERER = "https://sairus95.github.io/alerte-panier/";

    public static String userAgent(Context c) {
        String v = "?";
        try { v = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { /* inconnue */ }
        return "LotCheck/" + v + " (Android; https://github.com/sairus95/alerte-panier)";
    }

    /** Envoie la requête aux serveurs l'un après l'autre. Erreur : détail de chaque serveur essayé. */
    public static String query(Context c, String ql) throws Exception {
        byte[] body = ("data=" + URLEncoder.encode(ql, "UTF-8")).getBytes(StandardCharsets.UTF_8);
        String ua = userAgent(c);
        long start = System.currentTimeMillis();
        StringBuilder errors = new StringBuilder();
        String emptyJson = null;
        for (String ep : OverpassRules.SERVERS) {
            if (System.currentTimeMillis() - start > OverpassRules.BUDGET_MS) break;
            String host = new URL(ep).getHost(), err = null;
            for (int attempt = 0; attempt < 2; attempt++) {
                int[] code = { 0 };
                try {
                    String text = post(ep, body, ua, code);
                    OverpassRules.Answer a = OverpassRules.read(text);
                    if (a.error != null) { err = a.error; break; }
                    // Serveur régional sans résultat : la position est peut-être hors de sa zone, on continue.
                    if (a.empty && OverpassRules.regional(ep)) { emptyJson = a.json; err = null; break; }
                    return a.json;
                } catch (HttpStatus e) {
                    err = "HTTP " + e.code + (e.detail.isEmpty() ? "" : " (" + e.detail + ")");
                    if (attempt == 0 && OverpassRules.retryable(e.code)) { Thread.sleep(OverpassRules.RETRY_WAIT_MS); continue; }
                    break;
                } catch (java.net.SocketTimeoutException e) {
                    err = "délai dépassé"; break;
                } catch (java.net.UnknownHostException e) {
                    err = "pas de connexion"; break;
                } catch (Exception e) {
                    err = String.valueOf(e.getMessage()); break;
                }
            }
            if (err != null) {
                if (errors.length() > 0) errors.append(" ; ");
                errors.append(host).append(" : ").append(err);
            }
        }
        if (emptyJson != null) return emptyJson; // aucun autre serveur n'a répondu : réponse vide du serveur français
        throw new IllegalStateException(errors.length() > 0 ? errors.toString() : "aucun serveur disponible");
    }

    static final class HttpStatus extends Exception {
        private static final long serialVersionUID = 1L;
        final int code; final String detail;
        HttpStatus(int code, String detail) { super("HTTP " + code); this.code = code; this.detail = detail; }
    }

    private static String post(String ep, byte[] body, String ua, int[] code) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(ep).openConnection();
        try {
            h.setConnectTimeout(10000);
            h.setReadTimeout(45000);
            h.setRequestMethod("POST");
            h.setDoOutput(true);
            h.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
            h.setRequestProperty("Accept", "application/json, */*;q=0.5");
            h.setRequestProperty("User-Agent", ua);
            h.setRequestProperty("Referer", REFERER);
            try (OutputStream os = h.getOutputStream()) { os.write(body); }
            code[0] = h.getResponseCode();
            if (code[0] != 200) {
                String detail = "";
                try { InputStream es = h.getErrorStream(); if (es != null) detail = OverpassRules.snippet(read(es)); } catch (Exception e) { /* sans détail */ }
                throw new HttpStatus(code[0], "vide".equals(detail) ? "" : detail);
            }
            return read(h.getInputStream());
        } finally {
            h.disconnect();
        }
    }

    public static String read(InputStream in) throws Exception {
        try (InputStream i = in; ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = i.read(buf)) > 0) o.write(buf, 0, n);
            return o.toString("UTF-8");
        }
    }
}
