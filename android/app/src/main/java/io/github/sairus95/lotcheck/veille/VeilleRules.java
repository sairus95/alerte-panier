package io.github.sairus95.lotcheck.veille;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import io.github.sairus95.lotcheck.approche.ApprocheRules;

/**
 * Règles de la veille « application fermée », sans dépendance Android (testées par VeilleRulesTest).
 *
 * Le téléphone interroge lui-même RappelConso environ toutes les 30 minutes et compare les nouvelles
 * fiches à ce que l'application lui a confié : codes-barres suivis, enseignes (magasin choisi, magasins
 * habituels, enseignes cochées) et catégories suivies. Mêmes règles que reasons() dans core.js.
 */
public final class VeilleRules {
    private VeilleRules() {}

    public static final long MINUTE = 60_000L;
    public static final long HOUR = 60 * MINUTE;
    public static final long DAY = 24 * HOUR;
    /** Fréquence demandée au système (il peut espacer en économie d'énergie). */
    public static final long PERIOD = 30 * MINUTE;
    public static final long FLEX = 10 * MINUTE;
    /** Fiches publiées un peu avant la dernière vue : l'API peut les mettre en ligne avec ~1 h de retard. */
    public static final long LATE = 6 * HOUR;
    /** Au-delà de 3 fiches dans un même passage : une seule notification qui les résume. */
    public static final int MAX_SINGLE = 3;
    /** Identifiants vus ou annoncés gardés 30 jours. */
    public static final long KEEP = 30 * DAY;

    public static final String PRODUIT = "produit", FOYER = "foyer", ENSEIGNE = "enseigne", CATEGORIE = "categorie";

    /** Fiche RappelConso réduite à ce que la veille compare. */
    public static final class Recall {
        public final String id, title, distrib, cat;
        public final long at;
        public final List<String> gtins;
        /** Textes normalisés lus par les règles du foyer : fiche sans le titre (« risk ») et avec (« all »). */
        public String risk = "", all = "";
        public Recall(String id, String title, String date, String distrib, String cat, List<String> gtins) {
            this.id = id == null ? "" : id;
            this.title = title == null || title.trim().isEmpty() ? "Rappel de produit" : cap(title.trim());
            this.at = parseDate(date);
            this.distrib = distrib == null ? "" : distrib;
            this.cat = cat == null ? "" : cap(cat.trim());
            this.gtins = gtins == null ? Collections.<String>emptyList() : gtins;
        }
        /** Motif, risques, description du risque, préconisations ; titre, catégorie, sous-catégorie. */
        public Recall texts(String motif, String risques, String desc, String precos, String subcat) {
            risk = ApprocheRules.norm(motif + " " + risques + " " + desc + " " + precos);
            all = ApprocheRules.norm(title + " " + cat + " " + subcat) + " " + risk;
            return this;
        }
    }

    /** Membre du foyer : règles de priorité haute préparées par core.js (foyerRules). */
    public static final class Member {
        public final String name;
        public final List<Rule> rules;
        public Member(String name, List<Rule> rules) { this.name = name; this.rules = rules; }
    }

    /** Tous les motifs doivent figurer dans le texte choisi (« risk » ou « all »). */
    public static final class Rule {
        public final List<Pattern> need = new ArrayList<>();
        public final boolean riskOnly;
        public Rule(List<String> sources, String scope) {
            for (String src : sources) need.add(Pattern.compile(src));
            this.riskOnly = "risk".equals(scope);
        }
        public boolean test(Recall r) {
            String s = " " + (riskOnly ? r.risk : r.all) + " ";
            for (Pattern p : need) if (!p.matcher(s).find()) return false;
            return !need.isEmpty();
        }
    }

    /** Ce que l'application a confié au téléphone. */
    public static final class Config {
        public final Set<String> products = new LinkedHashSet<>();
        public final List<String> keys = new ArrayList<>();
        public final Map<String, String> labels;
        public final List<ApprocheRules.Brand> brands;
        public final Set<String> cats = new LinkedHashSet<>();
        public final List<Member> foyer = new ArrayList<>();
        public Config(List<String> products, List<String> keys, Map<String, String> labels, List<ApprocheRules.Brand> brands, List<String> cats) {
            for (String p : products) { String k = stripZ(p); if (!k.isEmpty()) this.products.add(k); }
            this.keys.addAll(keys);
            this.labels = labels;
            this.brands = brands;
            for (String c : cats) { String n = ApprocheRules.norm(c); if (!n.isEmpty()) this.cats.add(n); }
        }
        public boolean empty() { return products.isEmpty() && keys.isEmpty() && cats.isEmpty() && foyer.isEmpty(); }
        public String label(String key) {
            String l = labels == null ? null : labels.get(key);
            return l == null || l.isEmpty() ? key : l;
        }
    }

    public static final class Hit {
        public final Recall recall;
        public final String why, key;
        public Hit(Recall r, String why, String key) { this.recall = r; this.why = why; this.key = key; }
    }

    /* ---------- Lecture des fiches ---------- */

    public static String stripZ(String s) {
        if (s == null) return "";
        return s.replaceAll("\\D", "").replaceFirst("^0+", "");
    }

    private static final Pattern DIGITS = Pattern.compile("\\d{6,14}");

    /** Codes-barres : colonne gtin éventuelle, puis premier sous-champ de chaque produit de identification_produits. */
    public static List<String> gtins(String gtinField, String ident) {
        Set<String> out = new LinkedHashSet<>();
        if (gtinField != null) {
            Matcher m = DIGITS.matcher(gtinField);
            while (m.find()) { String k = stripZ(m.group()); if (!k.isEmpty()) out.add(k); }
        }
        if (ident != null) {
            for (String prod : ident.split("\\|")) {
                String first = prod.split("\\$", -1)[0].trim();
                if (first.matches("\\d{6,14}")) { String k = stripZ(first); if (!k.isEmpty()) out.add(k); }
            }
        }
        return new ArrayList<>(out);
    }

    private static final Pattern ISO = Pattern.compile(
        "^(\\d{4})-(\\d{2})-(\\d{2})(?:[T ](\\d{2}):(\\d{2})(?::(\\d{2}))?(?:\\.\\d+)?)?\\s*(Z|[+-]\\d{2}:?\\d{2})?");

    /** Date ISO de l'API (« 2026-12-10T08:15:00+00:00 », « 2026-12-10 ») en millisecondes, 0 si illisible. */
    public static long parseDate(String s) {
        if (s == null) return 0;
        Matcher m = ISO.matcher(s.trim());
        if (!m.find()) return 0;
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.ROOT);
        c.clear();
        c.set(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)) - 1, Integer.parseInt(m.group(3)),
            m.group(4) == null ? 0 : Integer.parseInt(m.group(4)), m.group(5) == null ? 0 : Integer.parseInt(m.group(5)),
            m.group(6) == null ? 0 : Integer.parseInt(m.group(6)));
        long t = c.getTimeInMillis();
        String z = m.group(7);
        if (z != null && !z.equals("Z")) {
            String d = z.replace(":", "");
            int off = (Integer.parseInt(d.substring(1, 3)) * 60 + Integer.parseInt(d.substring(3, 5))) * 60_000;
            t -= d.charAt(0) == '-' ? -off : off;
        } else if (z == null && m.group(4) != null) {
            t -= TimeZone.getTimeZone("Europe/Paris").getOffset(t); // heure sans fuseau : heure de Paris
        }
        return t;
    }

    /** Date pour la requête (« date_publication > … »), en UTC. */
    public static String iso(long t) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.ROOT);
        c.setTimeInMillis(t);
        return String.format(Locale.ROOT, "%04d-%02d-%02dT%02d:%02d:%02d+00:00", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1,
            c.get(Calendar.DAY_OF_MONTH), c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), c.get(Calendar.SECOND));
    }

    /* ---------- Comparaison ---------- */

    /** Même règle que soldAt() dans core.js : enseigne connue par son motif, inconnue (« x:nom ») par son nom. */
    public static boolean soldAt(String distrib, String key, List<ApprocheRules.Brand> brands) {
        String n = " " + ApprocheRules.norm(distrib) + " ";
        if (key.startsWith("x:")) return n.contains(" " + key.substring(2) + " ");
        for (ApprocheRules.Brand b : brands) if (b.key.equals(key)) return b.re.matcher(n).find();
        return false;
    }

    /** Raison de l'alerte, ou null : produit suivi d'abord, puis enseigne, puis catégorie. */
    public static Hit match(Recall r, Config c) {
        for (String g : r.gtins) if (c.products.contains(stripZ(g))) return new Hit(r, PRODUIT, "");
        for (Member m : c.foyer) for (Rule ru : m.rules) if (ru.test(r)) return new Hit(r, FOYER, m.name);
        for (String k : c.keys) if (soldAt(r.distrib, k, c.brands)) return new Hit(r, ENSEIGNE, k);
        if (!r.cat.isEmpty() && c.cats.contains(ApprocheRules.norm(r.cat))) return new Hit(r, CATEGORIE, "");
        return null;
    }

    /**
     * Fiches à annoncer : publiées après {@code after}, jamais vues ni annoncées, qui concernent l'utilisateur.
     * Produits suivis d'abord, puis les plus récentes.
     */
    public static List<Hit> select(List<Recall> recs, Config c, long after, Set<String> known) {
        List<Hit> out = new ArrayList<>();
        Set<String> ids = new LinkedHashSet<>();
        for (Recall r : recs) {
            if (r.id.isEmpty() || r.at <= after || known.contains(r.id) || !ids.add(r.id)) continue;
            Hit h = match(r, c);
            if (h != null) out.add(h);
        }
        Collections.sort(out, (a, b) -> {
            int pa = PRODUIT.equals(a.why) ? 0 : FOYER.equals(a.why) ? 1 : 2, pb = PRODUIT.equals(b.why) ? 0 : FOYER.equals(b.why) ? 1 : 2;
            if (pa != pb) return pa - pb;
            return Long.compare(b.recall.at, a.recall.at);
        });
        return out;
    }

    public static long newest(List<Recall> recs, long prev) {
        long n = prev;
        for (Recall r : recs) if (r.at > n) n = r.at;
        return n;
    }

    /* ---------- Textes (mêmes formules que whyText() dans app.js) ---------- */

    public static String title(Hit h, Config c) {
        if (PRODUIT.equals(h.why)) return "Un de vos produits est rappelé";
        if (FOYER.equals(h.why)) return "Rappel important pour " + h.key;
        if (ENSEIGNE.equals(h.why)) return "Nouveau rappel chez " + c.label(h.key);
        return "Nouveau rappel : " + h.recall.cat;
    }

    public static String summaryTitle(List<Hit> hits) {
        boolean prod = false, foyer = false;
        for (Hit h : hits) { if (PRODUIT.equals(h.why)) prod = true; if (FOYER.equals(h.why)) foyer = true; }
        return hits.size() + " nouveaux rappels vous concernent" + (prod ? ", dont un de vos produits" : foyer ? ", dont un pour votre foyer" : "");
    }

    public static String summaryBody(List<Hit> hits) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < hits.size() && i < 4; i++) { if (i > 0) b.append(" · "); b.append(hits.get(i).recall.title); }
        if (hits.size() > 4) b.append("…");
        return b.toString();
    }

    static String cap(String s) {
        return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(Locale.FRENCH) + s.substring(1);
    }
}
