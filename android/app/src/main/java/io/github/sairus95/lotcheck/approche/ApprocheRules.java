package io.github.sairus95.lotcheck.approche;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Règles de l'alerte « à l'approche d'un magasin », sans dépendance Android
 * (testées par ApprocheRulesTest, lancé avec un simple JDK).
 *
 * Principe : l'application envoie au téléphone, pour chaque enseigne, le nombre de rappels
 * en cours qui la citent. Le téléphone surveille les magasins proches (géorepérage du système)
 * et notifie à l'approche, même application fermée.
 */
public final class ApprocheRules {
    private ApprocheRules() {}

    /** Rayon d'approche autour d'un magasin (le système conseille au moins 100 à 150 m). */
    public static final float RADIUS_M = 300f;
    /** Temps passé dans le rayon avant une alerte « arrivée » si l'approche a été ignorée (trop rapide). */
    public static final int DWELL_MS = 2 * 60 * 1000;
    /** Rayon de recherche des magasins autour de la position. */
    public static final int SEARCH_RADIUS_M = 3000;
    /** Le système limite à 100 zones par application : 1 zone de suivi + les magasins. */
    public static final int MAX_STORES = 95;
    /** Vitesse au-delà de laquelle on considère que l'utilisateur passe devant (≈ 32 km/h). */
    public static final float MAX_SPEED_MS = 9f;
    public static final long HOUR = 3600_000L;
    public static final long DAY = 24 * HOUR;
    /** Même magasin : une alerte toutes les 6 h au plus. */
    public static final long STORE_COOLDOWN = 6 * HOUR;
    /** Même enseigne (autre magasin) : une alerte toutes les 3 h au plus. */
    public static final long BRAND_COOLDOWN = 3 * HOUR;
    /** Au plus 6 alertes d'approche par 24 h. */
    public static final int MAX_PER_DAY = 6;
    /** Liste de rappels trop ancienne (application pas ouverte depuis 30 jours) : plus d'alerte. */
    public static final long MAX_DATA_AGE = 30 * DAY;
    /** Magasins à rechercher de nouveau après 7 jours. */
    public static final long STORES_MAX_AGE = 7 * DAY;

    /* ---------- Textes ---------- */

    /** Même normalisation que AP.norm (core.js) : minuscules, sans accents, ponctuation en espaces. */
    public static String norm(String s) {
        if (s == null) return "";
        String n = Normalizer.normalize(s.toLowerCase(java.util.Locale.ROOT).replace("œ", "oe").replace("æ", "ae"), Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "");
        return n.replaceAll("[^a-z0-9]+", " ").trim();
    }

    public static final class Brand {
        public final String key, label;
        public final Pattern re;
        public Brand(String key, String label, String regex) {
            this.key = key; this.label = label; this.re = Pattern.compile(regex);
        }
    }

    /** Enseigne d'un magasin OpenStreetMap, d'après sa marque puis son nom. "" si inconnue. */
    public static String brandKey(String brand, String name, List<Brand> brands) {
        String k = match(brand, brands);
        return k.isEmpty() ? match(name, brands) : k;
    }
    private static String match(String text, List<Brand> brands) {
        String n = " " + norm(text) + " ";
        if (n.trim().isEmpty()) return "";
        for (Brand b : brands) if (b.re.matcher(n).find()) return b.key;
        return "";
    }

    /* ---------- Magasins ---------- */

    public static final class Store {
        public String id, name, key, addr;
        public double lat, lon, dist;
        public Store(String id, String name, String key, String addr, double lat, double lon) {
            this.id = id; this.name = name; this.key = key; this.addr = addr; this.lat = lat; this.lon = lon;
        }
    }

    public static final class Summary {
        public final String label;
        public final int n, other;
        public final List<String> titles;
        public Summary(String label, int n, int other, List<String> titles) {
            this.label = label; this.n = n; this.other = other;
            this.titles = titles == null ? new ArrayList<>() : titles;
        }
    }

    public static double distance(double lat1, double lon1, double lat2, double lon2) {
        double r = Math.PI / 180, x = (lat2 - lat1) * r, y = (lon2 - lon1) * r;
        double h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(y / 2) * Math.sin(y / 2);
        return 2 * 6371000 * Math.asin(Math.sqrt(h));
    }

    /**
     * Magasins à surveiller : ceux d'une enseigne citée par au moins un rappel en cours,
     * les plus proches d'abord, sans doublon, MAX_STORES au plus.
     */
    public static List<Store> select(List<Store> all, double lat, double lon, Map<String, Summary> sum, int max) {
        List<Store> out = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        for (Store s : all) {
            Summary m = sum.get(s.key);
            if (m == null || m.n <= 0 || ids.contains(s.id)) continue;
            ids.add(s.id);
            s.dist = distance(lat, lon, s.lat, s.lon);
            out.add(s);
        }
        Collections.sort(out, Comparator.comparingDouble(a -> a.dist));
        return out.size() > max ? new ArrayList<>(out.subList(0, max)) : out;
    }

    /**
     * Rayon de la zone de suivi : en sortir déclenche une nouvelle recherche de magasins.
     * 2 km par défaut ; plus petit en ville dense, quand les magasins surveillés sont tous proches.
     */
    public static float zoneRadius(List<Store> sel, int max) {
        if (sel.size() < max) return 2000f;
        double far = sel.get(sel.size() - 1).dist - 500;
        return (float) Math.max(500, Math.min(2000, far));
    }

    /* ---------- Décision ---------- */

    public static final String OK = "";

    /**
     * Faut-il notifier ? Renvoie OK, ou la raison du silence.
     * @param dwell true si l'utilisateur est resté DWELL_MS dans le rayon (pas de contrôle de vitesse)
     * @param speed vitesse en m/s, négative si inconnue
     * @param sent  heures des alertes d'approche déjà envoyées
     */
    public static String decide(Store s, Summary sum, long now, long dataAt, boolean dwell, float speed,
                                Map<String, Long> lastStore, Map<String, Long> lastBrand, List<Long> sent) {
        if (sum == null || sum.n <= 0) return "aucun-rappel";
        if (dataAt <= 0 || now - dataAt > MAX_DATA_AGE) return "liste-ancienne";
        if (!dwell && speed > MAX_SPEED_MS) return "trop-rapide";
        Long ls = lastStore.get(s.id);
        if (ls != null && now - ls < STORE_COOLDOWN) return "deja-magasin";
        Long lb = lastBrand.get(s.key);
        if (lb != null && now - lb < BRAND_COOLDOWN) return "deja-enseigne";
        int n = 0;
        for (Long t : sent) if (t != null && now - t < DAY) n++;
        if (n >= MAX_PER_DAY) return "quota";
        return OK;
    }

    /** Garde les heures d'envoi des dernières 24 h, plus la nouvelle. */
    public static List<Long> record(List<Long> sent, long now) {
        List<Long> out = new ArrayList<>();
        for (Long t : sent) if (t != null && now - t < DAY) out.add(t);
        out.add(now);
        return out;
    }

    /* ---------- Notification ---------- */

    public static String title(Store s) {
        String n = s.name == null || s.name.trim().isEmpty() ? "Magasin" : s.name.trim();
        return n + " à proximité";
    }

    public static String body(Summary m) {
        return m.n + (m.n > 1 ? " rappels en cours citent " : " rappel en cours cite ") + m.label + ". Vérifiez avant d'acheter.";
    }

    private static final String[] MOIS = { "janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc." };

    /** Texte détaillé : titres des rappels, rappels à distribution large (jamais masqués), date de la liste. */
    public static String bigText(Summary m, long dataAt, java.util.TimeZone tz) {
        StringBuilder b = new StringBuilder(body(m));
        int shown = 0;
        for (String t : m.titles) {
            if (t == null || t.trim().isEmpty()) continue;
            b.append("\n• ").append(cut(t.trim(), 70));
            shown++;
        }
        if (m.n > shown && shown > 0) b.append("\n• et ").append(m.n - shown).append(" autre").append(m.n - shown > 1 ? "s" : "");
        if (m.other > 0) {
            b.append("\nÀ vérifier aussi : ").append(m.other)
             .append(m.other > 1 ? " rappels vendus partout ou sans magasin précisé." : " rappel vendu partout ou sans magasin précisé.");
        }
        if (dataAt > 0) {
            java.util.Calendar c = java.util.Calendar.getInstance(tz);
            c.setTimeInMillis(dataAt);
            b.append("\nRappels au ").append(c.get(java.util.Calendar.DAY_OF_MONTH)).append(' ')
             .append(MOIS[c.get(java.util.Calendar.MONTH)]).append(" · Source : RappelConso");
        }
        return b.toString();
    }

    static String cut(String s, int n) {
        return s.length() <= n ? s : s.substring(0, n - 1).trim() + "…";
    }

    /* ---------- Rappels en cours vérifiés à l'arrivée (1.19.0) ----------
     * Mêmes règles que core.js : lifecycle() (fin de procédure, sinon 90 jours), soldAt(), isBroad(), et summary()
     * d'approche.js (titres les plus récents d'abord). */
    public static final int ACTIVE_DAYS = 90;
    /** Liste vérifiée il y a plus de 30 min : redemandée à RappelConso à l'arrivée dans un magasin. */
    public static final long LIVE_FRESH = 30 * 60_000L;
    /** Liste redemandée par la veille (application fermée) toutes les 6 h au plus. */
    public static final long LIVE_EVERY = 6 * HOUR;
    public static final int TITLES = 3;

    /** Fiche réduite à ce qui sert au résumé par enseigne. Dates en millisecondes (0 si absente). */
    public static final class Rec {
        public final String title, distrib;
        public final long pub, fin;
        public Rec(String title, String distrib, long pub, long fin) {
            this.title = title == null ? "" : title; this.distrib = distrib == null ? "" : distrib; this.pub = pub; this.fin = fin;
        }
    }

    static long dayStart(long t, java.util.TimeZone tz) {
        java.util.Calendar c = java.util.Calendar.getInstance(tz, java.util.Locale.ROOT);
        c.setTimeInMillis(t);
        c.set(java.util.Calendar.HOUR_OF_DAY, 0); c.set(java.util.Calendar.MINUTE, 0);
        c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** Même règle que lifecycle() : une fin antérieure à la publication n'est pas fiable. */
    public static boolean ended(Rec r, long now, java.util.TimeZone tz) {
        long today = dayStart(now, tz);
        if (r.fin > 0 && (r.pub <= 0 || r.fin >= dayStart(r.pub, tz))) return r.fin < today;
        return r.pub > 0 && today - r.pub > ACTIVE_DAYS * DAY;
    }

    /** Filtre de la requête : fin de procédure à venir, ou fiche publiée depuis moins de 90 jours (liveWhere de core.js). */
    public static String liveWhere(long now, java.util.TimeZone tz) {
        return "date_de_fin_de_la_procedure_de_rappel >= date'" + isoDay(now, tz) + "' or date_publication >= date'"
            + isoDay(now - ACTIVE_DAYS * DAY, tz) + "'";
    }

    static String isoDay(long t, java.util.TimeZone tz) {
        java.util.Calendar c = java.util.Calendar.getInstance(tz, java.util.Locale.ROOT);
        c.setTimeInMillis(t);
        return String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH));
    }

    /** Résumé par enseigne, comme summary() d'approche.js : seules les enseignes citées par un rappel en cours. */
    public static java.util.Map<String, Summary> summarize(List<Rec> recs, List<Brand> brands, long now, java.util.TimeZone tz) {
        List<Rec> live = new ArrayList<>();
        for (Rec r : recs) if (!ended(r, now, tz)) live.add(r);
        Collections.sort(live, new Comparator<Rec>() {
            @Override public int compare(Rec a, Rec b) { return Long.compare(b.pub, a.pub); }
        });
        java.util.Map<String, Summary> out = new java.util.LinkedHashMap<>();
        for (Brand b : brands) {
            List<String> titles = new ArrayList<>();
            int n = 0, other = 0;
            for (Rec r : live) {
                if (b.re.matcher(" " + norm(r.distrib) + " ").find()) {
                    n++;
                    if (titles.size() < TITLES) titles.add(r.title);
                } else if (io.github.sairus95.lotcheck.veille.VeilleRules.isBroad(r.distrib)) other++;
            }
            if (n > 0) out.put(b.key, new Summary(b.label, n, other, titles));
        }
        return out;
    }
}
