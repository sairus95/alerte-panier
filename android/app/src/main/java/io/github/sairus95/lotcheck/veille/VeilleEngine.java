package io.github.sairus95.lotcheck.veille;

import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;

import io.github.sairus95.lotcheck.MainActivity;
import io.github.sairus95.lotcheck.R;
import io.github.sairus95.lotcheck.approche.ApprocheRules;
import io.github.sairus95.lotcheck.systeme.Overpass;

/**
 * Veille des nouveaux rappels, application fermée : tâche périodique du système (JobScheduler, réseau
 * requis), requête anonyme à l'API RappelConso, comparaison sur le téléphone, notification Android.
 * Rien d'autre que la requête publique ne quitte le téléphone.
 */
public final class VeilleEngine {
    private VeilleEngine() {}

    static final String TAG = "LotCheckVeille";
    static final String PREFS = "lotcheck_veille";
    static final String CHANNEL = "rappels";
    static final String EXTRA = "lotcheck_rappel";
    static final int JOB_ID = 46018;
    static final String API = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records";
    /** 1.19.0 : index des codes-barres des alertes européennes et hors UE (publié chaque matin par GitHub). */
    static final String SHARED = "https://raw.githubusercontent.com/sairus95/alerte-panier/donnees/codes/alertes.json";
    static final String FIELDS = "id,numero_fiche,libelle,date_publication,identification_produits,distributeurs,categorie_produit,"
        + "sous_categorie_produit,motif_rappel,risques_encourus,description_complementaire_risque,preconisations_sanitaires,"
        + "marque_produit,modeles_ou_references";

    /** Application au premier plan : elle vérifie elle-même toutes les 15 min, la veille attend. */
    static volatile boolean foreground = false;
    static volatile VeillePlugin plugin = null;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static boolean hasNotifications(Context c) { return NotificationManagerCompat.from(c).areNotificationsEnabled(); }

    /* ---------- Planification ---------- */

    public static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        if (!prefs(c).getBoolean("enabled", false)) { js.cancel(JOB_ID); return; }
        if (js.getPendingJob(JOB_ID) != null) return; // déjà planifiée : ne pas remettre le compteur à zéro
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, VeilleJob.class))
            .setPeriodic(VeilleRules.PERIOD, VeilleRules.FLEX)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .build();
        // Une tâche refusée ne doit jamais arrêter Alerte Panier (ex. permission manquante, limite de tâches).
        try { js.schedule(job); }
        catch (Exception e) { Log.w(TAG, "veille non planifiée", e); prefs(c).edit().putString("error", "tâche refusée : " + e.getMessage()).apply(); }
    }

    /* ---------- Données confiées par l'application ---------- */

    static VeilleRules.Config config(SharedPreferences p) {
        List<String> products = strings(p.getString("products", "[]"));
        List<String> keys = strings(p.getString("keys", "[]"));
        List<String> cats = strings(p.getString("cats", "[]"));
        Map<String, String> labels = new HashMap<>();
        try {
            JSONObject o = new JSONObject(p.getString("labels", "{}"));
            Iterator<String> it = o.keys();
            while (it.hasNext()) { String k = it.next(); labels.put(k, o.optString(k)); }
        } catch (Exception e) { /* noms absents : clés affichées */ }
        List<ApprocheRules.Brand> brands = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(p.getString("brands", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONArray b = a.getJSONArray(i);
                try { brands.add(new ApprocheRules.Brand(b.getString(0), b.getString(1), b.getString(2))); }
                catch (Exception e) { /* motif illisible : enseigne ignorée */ }
            }
        } catch (Exception e) { Log.w(TAG, "enseignes illisibles", e); }
        VeilleRules.Config cfg = new VeilleRules.Config(products, keys, labels, brands, cats);
        // 1.14.0 : scans récents, noms comparables, mots ignorés et faibles, enseignes (codes article).
        cfg.scans(strings(p.getString("scans", "[]")));
        cfg.stop.addAll(strings(p.getString("stop", "[]")));
        cfg.weak.addAll(strings(p.getString("weak", "[]")));
        cfg.shops.addAll(strings(p.getString("shops", "[]")));
        try {
            JSONArray a = new JSONArray(p.getString("names", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                List<String> t = strings(o.optJSONArray("t") == null ? "[]" : o.optJSONArray("t").toString());
                List<String> b = strings(o.optJSONArray("b") == null ? "[]" : o.optJSONArray("b").toString());
                List<Double> w = new ArrayList<>();
                JSONArray wa = o.optJSONArray("w");
                for (int j = 0; j < t.size(); j++) w.add(wa == null ? 1.0 : wa.optDouble(j, 1.0));
                if (!t.isEmpty()) cfg.names.add(new VeilleRules.Name(o.optString("n"), t, w, b, o.optInt("c", 0) == 1));
            }
        } catch (Exception e) { Log.w(TAG, "noms illisibles", e); }
        try { // 1.22.0 : produits d'un proche { code ou nom: prénom }
            JSONObject o = new JSONObject(p.getString("owners", "{}"));
            Iterator<String> it = o.keys();
            while (it.hasNext()) { String k = it.next(); cfg.owners.put(k, o.optString(k)); }
        } catch (Exception e) { Log.w(TAG, "proches illisibles", e); }
        try { // Foyer : [{ name, rules: [{ need: [motifs], scope }] }] (données de santé, gardées sur le téléphone)
            JSONArray a = new JSONArray(p.getString("foyer", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject m = a.getJSONObject(i);
                List<VeilleRules.Rule> rules = new ArrayList<>();
                JSONArray rs = m.optJSONArray("rules");
                for (int j = 0; rs != null && j < rs.length(); j++) {
                    JSONObject ru = rs.getJSONObject(j);
                    try { rules.add(new VeilleRules.Rule(strings(ru.optJSONArray("need") == null ? "[]" : ru.optJSONArray("need").toString()), ru.optString("scope"))); }
                    catch (Exception e) { /* motif illisible : règle ignorée */ }
                }
                if (!rules.isEmpty()) cfg.foyer.add(new VeilleRules.Member(m.optString("name", "votre foyer"), rules));
            }
        } catch (Exception e) { Log.w(TAG, "foyer illisible", e); }
        try { // 1.19.0 : tickets surveillés : [[code, nom du produit reconnu], …]
            JSONArray a = new JSONArray(p.getString("tickets", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONArray t = a.optJSONArray(i);
                if (t != null) cfg.ticket(t.optString(0), t.optString(1));
            }
        } catch (Exception e) { Log.w(TAG, "tickets illisibles", e); }
        return cfg;
    }

    static List<String> strings(String json) {
        List<String> out = new ArrayList<>();
        try { JSONArray a = new JSONArray(json); for (int i = 0; i < a.length(); i++) out.add(a.optString(i)); }
        catch (Exception e) { /* vide */ }
        return out;
    }

    /** Identifiants gardés avec leur date (vus, annoncés), 30 jours. */
    static Map<String, Long> stamps(SharedPreferences p, String k) {
        Map<String, Long> out = new HashMap<>();
        try {
            JSONObject o = new JSONObject(p.getString(k, "{}"));
            Iterator<String> it = o.keys();
            while (it.hasNext()) { String id = it.next(); out.put(id, o.optLong(id)); }
        } catch (Exception e) { /* vide */ }
        return out;
    }

    static String stampsJson(Map<String, Long> m, long now) {
        JSONObject o = new JSONObject();
        for (Map.Entry<String, Long> e : m.entrySet()) {
            if (now - e.getValue() > VeilleRules.KEEP) continue;
            try { o.put(e.getKey(), e.getValue()); } catch (Exception x) { /* impossible */ }
        }
        return o.toString();
    }

    /* ---------- Passage de la veille ---------- */

    static void run(Context c) throws Exception {
        // 1.19.0 : liste des rappels en cours de l'alerte d'approche redemandée toutes les 6 h, même application fermée.
        try { io.github.sairus95.lotcheck.approche.ApprocheEngine.liveTick(c); }
        catch (Throwable t) { Log.w(TAG, "liste de l'alerte d'approche", t); }
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        if (!p.getBoolean("enabled", false) || foreground) return;
        VeilleRules.Config cfg = config(p);
        if (cfg.empty()) { p.edit().putLong("lastRun", now).putString("error", "").apply(); return; }
        long base = Math.max(VeilleRules.parseDate(p.getString("since", "")), p.getLong("last", 0));
        long after = base > 0 ? base - VeilleRules.LATE : 0;
        // 1.19.0 : alertes européennes et hors UE, même si RappelConso ne répond pas.
        try { runShared(c, p, cfg, now); } catch (Exception e) { Log.w(TAG, "index Europe / hors UE", e); }
        List<VeilleRules.Recall> recs;
        try {
            recs = parse(fetch(c, after));
        } catch (Exception e) {
            p.edit().putLong("lastRun", now).putString("error", e.getMessage() == null ? "réseau" : e.getMessage()).apply();
            throw e;
        }
        Map<String, Long> seen = stamps(p, "seen"), notified = stamps(p, "notified");
        Set<String> known = new HashSet<>(seen.keySet());
        known.addAll(notified.keySet());
        known.addAll(strings(p.getString("appSeen", "[]")));
        List<VeilleRules.Hit> hits = base == 0 ? new ArrayList<>() : VeilleRules.select(recs, cfg, after, known);
        if (!hits.isEmpty() && hasNotifications(c)) notify(c, hits, cfg);
        if (!hits.isEmpty()) io.github.sairus95.lotcheck.systeme.WidgetProvider.addUnread(c, hits.size(), hits.get(0).recall.title);
        for (VeilleRules.Recall r : recs) if (!r.id.isEmpty() && !seen.containsKey(r.id)) seen.put(r.id, now);
        for (VeilleRules.Hit h : hits) notified.put(h.recall.id, now);
        p.edit()
            .putString("seen", stampsJson(seen, now))
            .putString("notified", stampsJson(notified, now))
            .putLong("last", VeilleRules.newest(recs, Math.max(base, base == 0 ? now - VeilleRules.LATE : 0)))
            .putLong("lastRun", now).putInt("lastHits", hits.size()).putString("error", "")
            .apply();
    }

    /**
     * 1.19.0 : index des codes-barres Europe + hors UE, relu au plus toutes les 6 h et seulement s'il a changé
     * (ETag), comparé aux produits suivis, scans récents et codes des tickets. Une alerte n'est annoncée qu'une fois
     * (« notified », partagé avec les rappels français) ; celles déjà vues par l'application (« appShared ») sont ignorées.
     */
    static void runShared(Context c, SharedPreferences p, VeilleRules.Config cfg, long now) throws Exception {
        if (!cfg.hasCodes() || now - p.getLong("sharedAt", 0) < VeilleRules.SHARED_EVERY) return;
        String[] etag = { p.getString("sharedEtag", "") };
        int[] code = new int[1];
        String body = getCached(c, SHARED, etag, code);
        SharedPreferences.Editor ed = p.edit().putLong("sharedAt", now);
        if (code[0] == 304 || code[0] != 200) { ed.apply(); if (code[0] != 304) Log.w(TAG, "index HTTP " + code[0]); return; }
        List<VeilleRules.Recall> items = parseShared(body);
        Map<String, Long> notified = stamps(p, "notified");
        Set<String> known = new HashSet<>(notified.keySet());
        known.addAll(strings(p.getString("appShared", "[]")));
        List<VeilleRules.Hit> hits = VeilleRules.shared(items, cfg, known);
        if (!hits.isEmpty() && hasNotifications(c)) notify(c, hits, cfg);
        if (!hits.isEmpty()) io.github.sairus95.lotcheck.systeme.WidgetProvider.addUnread(c, hits.size(), hits.get(0).recall.title);
        for (VeilleRules.Hit h : hits) notified.put(h.recall.id, now);
        ed.putString("sharedEtag", etag[0]).putString("notified", stampsJson(notified, now)).putInt("sharedHits", hits.size()).apply();
    }
    /** { items: [[route, zone, pays, titre, [codes]]] } → fiches réduites (source et pays pour la notification). */
    static List<VeilleRules.Recall> parseShared(String json) throws Exception {
        JSONArray a = new JSONObject(json).optJSONArray("items");
        List<VeilleRules.Recall> out = new ArrayList<>();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONArray it = a.optJSONArray(i);
            if (it == null || it.length() < 5) continue;
            JSONArray g = it.optJSONArray(4);
            List<String> codes = new ArrayList<>();
            for (int j = 0; g != null && j < g.length(); j++) { String k = VeilleRules.stripZ(g.optString(j)); if (!k.isEmpty()) codes.add(k); }
            VeilleRules.Recall r = new VeilleRules.Recall(it.optString(0), it.optString(3), "", "", "", codes);
            boolean eu = "eu".equals(it.optString(1));
            r.source = eu ? "Safety Gate / RASFF (Commission européenne)" : "autorités du pays (onglet Monde)";
            r.pays = it.optString(2);
            out.add(r);
        }
        return out;
    }
    /** GET avec If-None-Match : code 304 si rien n'a changé ; etag[0] reçoit le nouvel ETag. */
    private static String getCached(Context c, String url, String[] etag, int[] code) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setRequestProperty("User-Agent", Overpass.userAgent(c));
            h.setRequestProperty("Accept", "application/json");
            if (etag[0] != null && !etag[0].isEmpty()) h.setRequestProperty("If-None-Match", etag[0]);
            code[0] = h.getResponseCode();
            if (code[0] != 200) return "";
            String e = h.getHeaderField("ETag");
            if (e != null) etag[0] = e;
            InputStream in = h.getInputStream();
            return in == null ? "" : Overpass.read(in);
        } finally {
            h.disconnect();
        }
    }
    /** Fiches publiées après {@code after} (les 100 plus récentes). Repli sans filtre si l'API refuse la requête. */
    static String fetch(Context c, long after) throws Exception {
        StringBuilder u = new StringBuilder(API).append("?order_by=").append(enc("date_publication desc")).append("&limit=100")
            .append("&select=").append(enc(FIELDS));
        if (after > 0) u.append("&where=").append(enc("date_publication > \"" + VeilleRules.iso(after) + "\""));
        int[] code = new int[1];
        String body = get(c, u.toString(), code);
        if (code[0] == 400) body = get(c, API + "?order_by=" + enc("date_publication desc") + "&limit=40", code);
        if (code[0] != 200) throw new Exception("RappelConso HTTP " + code[0]);
        return body;
    }

    static List<VeilleRules.Recall> parse(String json) throws Exception {
        JSONArray a = new JSONObject(json).optJSONArray("results");
        List<VeilleRules.Recall> out = new ArrayList<>();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            String id = str(o, "id");
            if (id.isEmpty()) id = str(o, "numero_fiche");
            out.add(new VeilleRules.Recall(id, str(o, "libelle"), str(o, "date_publication"), str(o, "distributeurs"),
                str(o, "categorie_produit"), VeilleRules.gtins(str(o, "gtin"), str(o, "identification_produits")))
                .products(str(o, "marque_produit"), str(o, "modeles_ou_references"))
                .texts(str(o, "motif_rappel"), str(o, "risques_encourus"), str(o, "description_complementaire_risque"),
                    str(o, "preconisations_sanitaires"), str(o, "sous_categorie_produit")));
        }
        return out;
    }

    private static String str(JSONObject o, String k) {
        Object v = o.opt(k);
        if (v == null || v == JSONObject.NULL) return "";
        if (v instanceof JSONArray) {
            JSONArray a = (JSONArray) v;
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < a.length(); i++) { if (i > 0) b.append(" | "); b.append(a.optString(i)); }
            return b.toString();
        }
        return String.valueOf(v);
    }

    private static String enc(String s) {
        try { return java.net.URLEncoder.encode(s, "UTF-8").replace("+", "%20"); } catch (Exception e) { return s; }
    }

    private static String get(Context c, String url, int[] code) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(15000);
            h.setReadTimeout(25000);
            h.setRequestProperty("User-Agent", Overpass.userAgent(c));
            h.setRequestProperty("Accept", "application/json");
            code[0] = h.getResponseCode();
            InputStream in = code[0] >= 400 ? h.getErrorStream() : h.getInputStream();
            return in == null ? "" : Overpass.read(in);
        } finally {
            h.disconnect();
        }
    }

    /* ---------- Notifications ---------- */

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Nouveaux rappels", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Rappels qui concernent vos produits, vos achats, votre foyer, vos magasins habituels, vos enseignes ou vos catégories, en France, en Europe et dans le monde, même Alerte Panier fermé");
        nm.createNotificationChannel(ch);
    }

    @SuppressLint("MissingPermission")
    static void notify(Context c, List<VeilleRules.Hit> hits, VeilleRules.Config cfg) {
        ensureChannel(c);
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        try {
            if (hits.size() <= VeilleRules.MAX_SINGLE) {
                for (VeilleRules.Hit h : hits) {
                    int id = 0x5200 + (h.recall.id.hashCode() & 0xFFFF);
                    NotificationCompat.Builder b = base(c, id, h.recall.id)
                        .setContentTitle(VeilleRules.title(h, cfg))
                        .setContentText(VeilleRules.body(h))
                        .setStyle(new NotificationCompat.BigTextStyle().bigText(VeilleRules.body(h) + "\nSource : " + h.recall.source + ". Touchez pour voir la fiche."));
                    nm.notify(id, b.build());
                }
            } else {
                int id = 0x51FF;
                NotificationCompat.Builder b = base(c, id, "")
                    .setContentTitle(VeilleRules.summaryTitle(hits))
                    .setContentText(VeilleRules.summaryBody(hits))
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(VeilleRules.summaryBody(hits) + "\nTouchez pour voir vos alertes."));
                nm.notify(id, b.build());
            }
        } catch (SecurityException e) { /* notifications refusées */ }
    }

    private static NotificationCompat.Builder base(Context c, int id, String recallId) {
        Intent open = new Intent(c, MainActivity.class)
            .setAction("io.github.sairus95.lotcheck.RAPPEL")
            .setData(Uri.parse("lotcheck://rappel/" + (recallId.isEmpty() ? "liste" : Uri.encode(recallId))))
            .putExtra(EXTRA, recallId.isEmpty() ? "*" : recallId)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_lotcheck)
            .setColor(0xFFC8231B)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pi)
            .setAutoCancel(true);
    }

    /** Fiche touchée dans une notification, gardée jusqu'à ce que l'application la lise. */
    static void savePending(Context c, Intent i) {
        if (i == null) return;
        String s = i.getStringExtra(EXTRA);
        if (s == null) return;
        prefs(c).edit().putString("pending", s).apply();
        i.removeExtra(EXTRA);
    }
}
