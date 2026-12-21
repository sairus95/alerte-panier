package io.github.sairus95.lotcheck.approche;

import android.Manifest;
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
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;
import android.os.PersistableBundle;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofenceStatusCodes;
import com.google.android.gms.location.GeofencingClient;
import com.google.android.gms.location.GeofencingEvent;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import com.google.android.gms.tasks.Tasks;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.TimeUnit;

import io.github.sairus95.lotcheck.MainActivity;
import io.github.sairus95.lotcheck.R;
import io.github.sairus95.lotcheck.systeme.Overpass;

/**
 * Alerte à l'approche d'un magasin, application fermée : géorepérage du système (Google Play
 * services), recherche des magasins dans OpenStreetMap, notification Android.
 * Tout est traité sur le téléphone ; seule une position arrondie (~100 m) part vers OpenStreetMap.
 */
public final class ApprocheEngine {
    private ApprocheEngine() {}

    static final String TAG = "LotCheckApproche";
    static final String PREFS = "lotcheck_approche";
    static final String CHANNEL = "approche";
    static final String ZONE_ID = "zone";
    static final String EXTRA_STORE = "lotcheck_approche_store";
    static final int JOB_ID = 46017;
    /** Grandes surfaces alimentaires et supérettes / bio d'enseigne (les enseignes inconnues sont déjà écartées). Même liste que core.js. */
    private static final String SHOPS = "^(supermarket|hypermarket|convenience|organic)$";

    /** Application au premier plan : l'alerte est affichée dans l'app plutôt qu'en notification. */
    static volatile boolean foreground = false;
    static volatile ApprochePlugin plugin = null;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /* ---------- Autorisations ---------- */

    static boolean hasFine(Context c) {
        return ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean hasBackground(Context c) {
        if (Build.VERSION.SDK_INT < 29) return hasFine(c);
        return hasFine(c) && ContextCompat.checkSelfPermission(c, "android.permission.ACCESS_BACKGROUND_LOCATION") == PackageManager.PERMISSION_GRANTED;
    }

    static boolean hasNotifications(Context c) {
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    static boolean playServices(Context c) {
        try {
            return GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(c) == ConnectionResult.SUCCESS;
        } catch (Throwable t) {
            return false;
        }
    }

    static boolean ready(Context c) {
        return prefs(c).getBoolean("enabled", false) && hasBackground(c) && playServices(c);
    }

    /* ---------- Données reçues de l'application ---------- */

    static List<ApprocheRules.Brand> brands(Context c) {
        List<ApprocheRules.Brand> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(c).getString("brands", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONArray b = a.getJSONArray(i);
                try { out.add(new ApprocheRules.Brand(b.getString(0), b.getString(1), b.getString(2))); }
                catch (Exception e) { /* motif illisible : enseigne ignorée */ }
            }
        } catch (Exception e) { Log.w(TAG, "enseignes illisibles", e); }
        return out;
    }

    /* ---------- Rappels en cours vérifiés à l'arrivée (1.19.0) ----------
     * Le résumé par enseigne venait de la dernière ouverture de l'application (parfois vieux de plusieurs jours).
     * Maintenant le téléphone redemande à RappelConso toutes les fiches en cours (une requête « export », anonyme) :
     * à l'arrivée dans un magasin si la liste a plus de 30 min, et toutes les 6 h avec la veille. */
    static final String LIVE_API = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/exports/json";
    static final String LIVE_FIELDS = "numero_fiche,libelle,modeles_ou_references,marque_produit,distributeurs,date_publication,date_de_fin_de_la_procedure_de_rappel";
    static final int LIVE_BUDGET_MS = 8000;

    /** Nouvelle liste des rappels en cours : résumé enregistré (summary, dataAt, liveAt). Faux si le réseau n'a pas répondu. */
    static synchronized boolean liveRefresh(Context c) {
        long now = System.currentTimeMillis();
        try {
            String where = ApprocheRules.liveWhere(now, TimeZone.getDefault());
            String base = LIVE_API + "?where=" + enc(where) + "&order_by=" + enc("date_publication desc") + "&limit=2000";
            String body;
            try { body = httpGet(c, base + "&select=" + enc(LIVE_FIELDS)); }
            catch (java.io.IOException e) { body = httpGet(c, base); } // champ renommé : sans sélection
            JSONArray a = new JSONArray(body);
            List<ApprocheRules.Rec> recs = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                String title = o.optString("libelle", "").trim();
                if (title.isEmpty()) title = (o.optString("modeles_ou_references", "").replace("¤", " · ") + " — " + o.optString("marque_produit", "")).trim();
                recs.add(new ApprocheRules.Rec(title, o.optString("distributeurs", ""),
                    io.github.sairus95.lotcheck.veille.VeilleRules.parseDate(o.optString("date_publication", "")),
                    io.github.sairus95.lotcheck.veille.VeilleRules.parseDate(o.optString("date_de_fin_de_la_procedure_de_rappel", ""))));
            }
            Map<String, ApprocheRules.Summary> sum = ApprocheRules.summarize(recs, brands(c), now, TimeZone.getDefault());
            JSONObject out = new JSONObject();
            for (Map.Entry<String, ApprocheRules.Summary> e : sum.entrySet()) {
                ApprocheRules.Summary m = e.getValue();
                out.put(e.getKey(), new JSONObject().put("label", m.label).put("n", m.n).put("other", m.other).put("titles", new JSONArray(m.titles)));
            }
            prefs(c).edit().putString("summary", out.toString()).putLong("dataAt", now).putLong("liveAt", now).putString("liveError", "").apply();
            return true;
        } catch (Exception e) {
            prefs(c).edit().putString("liveError", e.getMessage() == null ? "réseau" : e.getMessage()).apply();
            Log.w(TAG, "liste des rappels en cours indisponible", e);
            return false;
        }
    }

    /** Liste redemandée par la veille si elle a plus de 6 h ; zones réinscrites (de nouvelles enseignes peuvent avoir des rappels). */
    public static void liveTick(Context c) {
        if (!prefs(c).getBoolean("enabled", false) || brands(c).isEmpty()) return;
        if (System.currentTimeMillis() - prefs(c).getLong("liveAt", 0) < ApprocheRules.LIVE_EVERY) return;
        if (liveRefresh(c)) apply(c);
    }

    private static String enc(String s) throws java.io.UnsupportedEncodingException { return java.net.URLEncoder.encode(s, "UTF-8"); }

    /** GET avec un budget total de 8 s (le système laisse peu de temps à un événement de zone). */
    static String httpGet(Context c, String url) throws java.io.IOException {
        long end = System.currentTimeMillis() + LIVE_BUDGET_MS;
        java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
        try {
            h.setConnectTimeout(4000);
            h.setReadTimeout(4000);
            h.setRequestProperty("User-Agent", io.github.sairus95.lotcheck.systeme.Overpass.userAgent(c));
            h.setRequestProperty("Accept", "application/json");
            int code = h.getResponseCode();
            if (code != 200) throw new java.io.IOException("HTTP " + code);
            java.io.InputStream in = h.getInputStream();
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                b.write(buf, 0, n);
                if (System.currentTimeMillis() > end) throw new java.io.IOException("trop lent");
            }
            return b.toString("UTF-8");
        } finally { h.disconnect(); }
    }

    static Map<String, ApprocheRules.Summary> summary(Context c) {
        Map<String, ApprocheRules.Summary> out = new HashMap<>();
        try {
            JSONObject o = new JSONObject(prefs(c).getString("summary", "{}"));
            Iterator<String> it = o.keys();
            while (it.hasNext()) {
                String k = it.next();
                JSONObject m = o.getJSONObject(k);
                List<String> titles = new ArrayList<>();
                JSONArray t = m.optJSONArray("titles");
                if (t != null) for (int i = 0; i < t.length(); i++) titles.add(t.optString(i));
                out.put(k, new ApprocheRules.Summary(m.optString("label", k), m.optInt("n"), m.optInt("other"), titles));
            }
        } catch (Exception e) { Log.w(TAG, "résumé illisible", e); }
        return out;
    }

    static List<ApprocheRules.Store> stores(Context c) {
        List<ApprocheRules.Store> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(c).getString("stores", "[]"));
            for (int i = 0; i < a.length(); i++) out.add(storeFrom(a.getJSONObject(i)));
        } catch (Exception e) { Log.w(TAG, "magasins illisibles", e); }
        return out;
    }

    static ApprocheRules.Store storeFrom(JSONObject o) {
        return new ApprocheRules.Store(o.optString("id"), o.optString("name"), o.optString("key"), o.optString("addr"),
            o.optDouble("lat"), o.optDouble("lon"));
    }

    static JSONObject storeJson(ApprocheRules.Store s) {
        JSONObject o = new JSONObject();
        try {
            o.put("id", s.id); o.put("name", s.name); o.put("key", s.key); o.put("addr", s.addr);
            o.put("lat", s.lat); o.put("lon", s.lon);
        } catch (Exception e) { /* impossible */ }
        return o;
    }

    /* ---------- Géorepérage ---------- */

    static PendingIntent fenceIntent(Context c) {
        Intent i = new Intent(c, GeofenceReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        // Le système complète l'intention avec l'événement : elle doit être modifiable (Android 12+).
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
        return PendingIntent.getBroadcast(c, 0, i, flags);
    }

    static void removeAll(Context c) {
        try { LocationServices.getGeofencingClient(c).removeGeofences(fenceIntent(c)); }
        catch (Throwable t) { /* rien à retirer */ }
        prefs(c).edit().putInt("fenced", 0).apply();
    }

    /** (Ré)inscrit les zones d'après les magasins déjà connus. Appelé à chaque synchro, au démarrage du téléphone, après une recherche. */
    @SuppressLint("MissingPermission")
    static void apply(Context c) {
        SharedPreferences p = prefs(c);
        if (!ready(c)) { removeAll(c); return; }
        double lat = Double.longBitsToDouble(p.getLong("centerLat", Double.doubleToLongBits(Double.NaN)));
        double lon = Double.longBitsToDouble(p.getLong("centerLon", Double.doubleToLongBits(Double.NaN)));
        long storesAt = p.getLong("storesAt", 0);
        if (Double.isNaN(lat) || System.currentTimeMillis() - storesAt > ApprocheRules.STORES_MAX_AGE) {
            scheduleRefresh(c, Double.NaN, Double.NaN);
            if (Double.isNaN(lat)) return;
        }
        List<ApprocheRules.Store> sel = ApprocheRules.select(stores(c), lat, lon, summary(c), ApprocheRules.MAX_STORES);
        float zone = ApprocheRules.zoneRadius(sel, ApprocheRules.MAX_STORES);

        List<Geofence> fences = new ArrayList<>();
        fences.add(new Geofence.Builder().setRequestId(ZONE_ID)
            .setCircularRegion(lat, lon, zone)
            .setExpirationDuration(Geofence.NEVER_EXPIRE)
            .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_EXIT)
            .setNotificationResponsiveness(5 * 60 * 1000)
            .build());
        for (ApprocheRules.Store s : sel) {
            fences.add(new Geofence.Builder().setRequestId(s.id)
                .setCircularRegion(s.lat, s.lon, ApprocheRules.RADIUS_M)
                .setExpirationDuration(Geofence.NEVER_EXPIRE)
                .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER | Geofence.GEOFENCE_TRANSITION_DWELL)
                .setLoiteringDelay(ApprocheRules.DWELL_MS)
                .setNotificationResponsiveness(60 * 1000)
                .build());
        }
        // Pas de déclenchement immédiat : déjà sur place à l'inscription, l'application ouverte s'en charge.
        GeofencingRequest req = new GeofencingRequest.Builder().setInitialTrigger(0).addGeofences(fences).build();
        GeofencingClient client = LocationServices.getGeofencingClient(c);
        PendingIntent pi = fenceIntent(c);
        final int count = sel.size();
        try {
            client.removeGeofences(pi).addOnCompleteListener(t -> {
                try {
                    client.addGeofences(req, pi)
                        .addOnSuccessListener(v -> p.edit().putInt("fenced", count).putString("error", "").apply())
                        .addOnFailureListener(e -> {
                            Log.w(TAG, "inscription des zones impossible", e);
                            p.edit().putInt("fenced", 0).putString("error", String.valueOf(e.getMessage())).apply();
                        });
                } catch (Exception e) { // autorisation retirée entre-temps : pas d'arrêt de l'application
                    p.edit().putInt("fenced", 0).putString("error", "autorisation").apply();
                }
            });
        } catch (SecurityException e) {
            p.edit().putInt("fenced", 0).putString("error", "autorisation").apply();
        }
    }

    /* ---------- Recherche des magasins (en arrière-plan) ---------- */

    static void scheduleRefresh(Context c, double lat, double lon) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        PersistableBundle x = new PersistableBundle();
        x.putDouble("lat", lat);
        x.putDouble("lon", lon);
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, ApprocheJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setBackoffCriteria(15 * 60 * 1000, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
            .setExtras(x)
            .build();
        // Une tâche refusée ne doit jamais arrêter Alerte Panier (ex. permission manquante, limite de tâches).
        try { js.schedule(job); }
        catch (Exception e) { Log.w(TAG, "recherche des magasins non planifiée", e); prefs(c).edit().putString("error", "tâche refusée : " + e.getMessage()).apply(); }
    }

    /** Recherche les magasins autour de la position (donnée, ou position actuelle), puis inscrit les zones. Hors du fil principal. */
    @SuppressLint("MissingPermission")
    static void refreshNow(Context c, double lat, double lon) throws Exception {
        if (!ready(c)) return;
        if (Double.isNaN(lat) || Double.isNaN(lon)) {
            Location l = Tasks.await(LocationServices.getFusedLocationProviderClient(c)
                .getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null), 30, TimeUnit.SECONDS);
            if (l == null) l = Tasks.await(LocationServices.getFusedLocationProviderClient(c).getLastLocation(), 10, TimeUnit.SECONDS);
            if (l == null) throw new IllegalStateException("position inconnue");
            lat = l.getLatitude(); lon = l.getLongitude();
        }
        // Position arrondie à ~100 m avant d'être envoyée à OpenStreetMap.
        double rl = Math.round(lat * 1000) / 1000.0, ro = Math.round(lon * 1000) / 1000.0;
        List<ApprocheRules.Store> found = fetchStores(c, rl, ro, brands(c));
        JSONArray a = new JSONArray();
        for (ApprocheRules.Store s : found) a.put(storeJson(s));
        prefs(c).edit()
            .putString("stores", a.toString())
            .putLong("storesAt", System.currentTimeMillis())
            .putLong("centerLat", Double.doubleToLongBits(rl))
            .putLong("centerLon", Double.doubleToLongBits(ro))
            .apply();
        apply(c);
    }

    static List<ApprocheRules.Store> fetchStores(Context c, double lat, double lon, List<ApprocheRules.Brand> brands) throws Exception {
        String ql = "[out:json][timeout:25];(nwr[\"shop\"~\"" + SHOPS + "\"](around:" + ApprocheRules.SEARCH_RADIUS_M + ","
            + String.format(Locale.ROOT, "%.3f,%.3f", lat, lon) + "););out center tags;";
        return parseStores(Overpass.query(c, ql), brands);
    }

    static List<ApprocheRules.Store> parseStores(String json, List<ApprocheRules.Brand> brands) throws Exception {
        List<ApprocheRules.Store> out = new ArrayList<>();
        JSONArray els = new JSONObject(json).optJSONArray("elements");
        if (els == null) return out;
        for (int i = 0; i < els.length() && out.size() < 600; i++) {
            JSONObject el = els.getJSONObject(i), t = el.optJSONObject("tags"), ce = el.optJSONObject("center");
            if (t == null) continue;
            double la = el.has("lat") ? el.optDouble("lat") : ce != null ? ce.optDouble("lat") : Double.NaN;
            double lo = el.has("lon") ? el.optDouble("lon") : ce != null ? ce.optDouble("lon") : Double.NaN;
            if (Double.isNaN(la) || Double.isNaN(lo)) continue;
            String key = ApprocheRules.brandKey(t.optString("brand"), t.optString("name"), brands);
            if (key.isEmpty()) continue;
            String name = t.optString("name", t.optString("brand", "Magasin"));
            String addr = join(t.optString("addr:housenumber"), t.optString("addr:street"), t.optString("addr:city"));
            out.add(new ApprocheRules.Store(el.optString("type") + "/" + el.optLong("id"), name, key, addr, la, lo));
        }
        return out;
    }

    private static String join(String... parts) {
        StringBuilder b = new StringBuilder();
        for (String s : parts) if (s != null && !s.isEmpty()) { if (b.length() > 0) b.append(' '); b.append(s); }
        return b.toString();
    }

    /* ---------- Événements du système ---------- */

    static void onGeofence(Context c, Intent intent) {
        GeofencingEvent ev = GeofencingEvent.fromIntent(intent);
        if (ev == null) return;
        if (ev.hasError()) {
            // Localisation coupée : le système retire les zones. Elles seront remises à l'ouverture de l'app ou au redémarrage.
            if (ev.getErrorCode() == GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE) prefs(c).edit().putInt("fenced", 0).apply();
            return;
        }
        int tr = ev.getGeofenceTransition();
        Location loc = ev.getTriggeringLocation();
        List<Geofence> list = ev.getTriggeringGeofences();
        if (list == null) return;
        for (Geofence g : list) {
            if (ZONE_ID.equals(g.getRequestId())) {
                if (tr == Geofence.GEOFENCE_TRANSITION_EXIT)
                    scheduleRefresh(c, loc != null ? loc.getLatitude() : Double.NaN, loc != null ? loc.getLongitude() : Double.NaN);
                continue;
            }
            if (tr != Geofence.GEOFENCE_TRANSITION_ENTER && tr != Geofence.GEOFENCE_TRANSITION_DWELL) continue;
            float speed = loc != null && loc.hasSpeed() ? loc.getSpeed() : -1f;
            approach(c, g.getRequestId(), tr == Geofence.GEOFENCE_TRANSITION_DWELL, speed, false);
        }
    }

    /** Décide et alerte pour un magasin. force : essai depuis les réglages (sans délai ni quota). */
    static String approach(Context c, String storeId, boolean dwell, float speed, boolean force) {
        ApprocheRules.Store s = null;
        for (ApprocheRules.Store x : stores(c)) if (x.id.equals(storeId)) { s = x; break; }
        if (s == null) return "magasin-inconnu";
        return approach(c, s, dwell, speed, force);
    }

    static String approach(Context c, ApprocheRules.Store s, boolean dwell, float speed, boolean force) {
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        Map<String, Long> lastStore = longMap(p.getString("lastStore", "{}"));
        Map<String, Long> lastBrand = longMap(p.getString("lastBrand", "{}"));
        List<Long> sent = longList(p.getString("sent", "[]"));
        // 1.19.0 : si rien d'autre n'empêche l'alerte (vitesse, délais, quota), liste des rappels en cours vérifiée
        // maintenant auprès de RappelConso quand elle a plus de 30 min. Sans réseau : la dernière liste enregistrée.
        if (!force && now - p.getLong("liveAt", 0) > ApprocheRules.LIVE_FRESH) {
            ApprocheRules.Summary probe = new ApprocheRules.Summary(s.key, 1, 0, null);
            String pre = ApprocheRules.decide(s, probe, now, now, dwell, speed, lastStore, lastBrand, sent);
            if (!ApprocheRules.OK.equals(pre)) return pre;
            liveRefresh(c);
        }
        ApprocheRules.Summary m = summary(c).get(s.key);
        long dataAt = p.getLong("dataAt", 0);
        String why = force ? (m == null || m.n <= 0 ? "aucun-rappel" : ApprocheRules.OK)
            : ApprocheRules.decide(s, m, now, dataAt, dwell, speed, lastStore, lastBrand, sent);
        if (!ApprocheRules.OK.equals(why)) return why;

        if (!force) {
            lastStore.put(s.id, now);
            lastBrand.put(s.key, now);
            prune(lastStore, now);
            p.edit().putString("lastStore", new JSONObject(lastStore).toString())
                .putString("lastBrand", new JSONObject(lastBrand).toString())
                .putString("sent", new JSONArray(ApprocheRules.record(sent, now)).toString())
                .apply();
        }

        ApprochePlugin pl = plugin;
        if (foreground && pl != null && !force) {
            pl.emitApproach(s, m);
            return ApprocheRules.OK;
        }
        notify(c, s, m, dataAt);
        return ApprocheRules.OK;
    }

    private static void prune(Map<String, Long> m, long now) {
        Iterator<Map.Entry<String, Long>> it = m.entrySet().iterator();
        while (it.hasNext()) if (now - it.next().getValue() > ApprocheRules.DAY) it.remove();
    }

    static Map<String, Long> longMap(String json) {
        Map<String, Long> out = new HashMap<>();
        try {
            JSONObject o = new JSONObject(json);
            Iterator<String> it = o.keys();
            while (it.hasNext()) { String k = it.next(); out.put(k, o.getLong(k)); }
        } catch (Exception e) { /* vide */ }
        return out;
    }

    static List<Long> longList(String json) {
        List<Long> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) out.add(a.getLong(i));
        } catch (Exception e) { /* vide */ }
        return out;
    }

    /* ---------- Notification ---------- */

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Magasin à proximité", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Rappels en cours de l'enseigne quand vous approchez d'un magasin");
        nm.createNotificationChannel(ch);
    }

    @SuppressLint("MissingPermission")
    static void notify(Context c, ApprocheRules.Store s, ApprocheRules.Summary m, long dataAt) {
        if (!hasNotifications(c)) return;
        ensureChannel(c);
        int id = 0x4C00 + (s.id.hashCode() & 0x3FF);
        Intent open = new Intent(c, MainActivity.class)
            .setAction("io.github.sairus95.lotcheck.APPROCHE")
            .putExtra(EXTRA_STORE, storeJson(s).toString())
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_lotcheck)
            .setColor(0xFFC8231B)
            .setContentTitle(ApprocheRules.title(s))
            .setContentText(ApprocheRules.body(m))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(ApprocheRules.bigText(m, dataAt, TimeZone.getDefault())))
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setTimeoutAfter(2 * ApprocheRules.HOUR);
        try { NotificationManagerCompat.from(c).notify(id, b.build()); }
        catch (SecurityException e) { /* notifications refusées */ }
    }

    /** Magasin touché dans une notification, gardé jusqu'à ce que l'application le lise. */
    static void savePending(Context c, Intent i) {
        if (i == null) return;
        String s = i.getStringExtra(EXTRA_STORE);
        if (s == null) return;
        prefs(c).edit().putString("pending", s).apply();
        i.removeExtra(EXTRA_STORE);
    }
}
