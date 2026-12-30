package io.github.sairus95.lotcheck.veille;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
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
 * 1.19.0 : aussi les codes-barres probables des tickets (catalogue Open Food Facts) et, toutes les 6 h,
 * l'index des codes-barres des alertes européennes et hors UE (branche « donnees », codes/alertes.json).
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
    /** 1.14.0 : scan récent, code article d'une étiquette à prix variable, nom proche. */
    public static final String SCAN = "scan", VARIABLE = "variable", NOM = "nom";
    /** 1.19.0 : produit reconnu sur un ticket, alerte européenne, rappel hors UE. */
    public static final String TICKET = "ticket", EUROPE = "europe", MONDE = "monde";
    /** Index Europe + hors UE relu au plus toutes les 6 h (quelques centaines de Ko, ETag). */
    public static final long SHARED_EVERY = 6 * HOUR;

    /** Fiche RappelConso réduite à ce que la veille compare. */
    public static final class Recall {
        public final String id, title, distrib, cat;
        public final long at;
        public final List<String> gtins;
        /** Marque et modèles (comparaison par le nom). */
        public String brand = "", models = "";
        List<String> tokAll, tokBrand;
        /** Textes normalisés lus par les règles du foyer : fiche sans le titre (« risk ») et avec (« all »). */
        public String risk = "", all = "";
        /** 1.19.0 : source affichée dans la notification ; pays de l'alerte (Europe, hors UE). */
        public String source = "RappelConso", pays = "";
        public Recall(String id, String title, String date, String distrib, String cat, List<String> gtins) {
            this.id = id == null ? "" : id;
            this.title = title == null || title.trim().isEmpty() ? "Rappel de produit" : cap(title.trim());
            this.at = parseDate(date);
            this.distrib = distrib == null ? "" : distrib;
            this.cat = cat == null ? "" : cap(cat.trim());
            this.gtins = gtins == null ? Collections.<String>emptyList() : gtins;
        }
        public Recall products(String brand, String models) {
            this.brand = brand == null ? "" : brand;
            this.models = models == null ? "" : models;
            tokAll = null;
            return this;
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

    /** Nom comparable préparé par core.js (nameEntry) : mots, poids, mots de la marque, produit avec code-barres. */
    public static final class Name {
        public final String n;
        public final List<String> t, b;
        public final List<Double> w;
        public final boolean c;
        public Name(String n, List<String> t, List<Double> w, List<String> b, boolean c) {
            this.n = n == null ? "" : n; this.t = t; this.w = w; this.b = b; this.c = c;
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
        /** 1.14.0 : scans récents, noms, mots ignorés et faibles (core.js), enseignes pour les codes article. */
        public final Set<String> scans = new LinkedHashSet<>();
        public final Set<String> variables = new HashSet<>();
        public final List<Name> names = new ArrayList<>();
        public final Set<String> stop = new HashSet<>(), weak = new HashSet<>();
        public final List<String> shops = new ArrayList<>();
        /** 1.22.0 : produits d'un proche, code-barres (sans zéros de tête) ou nom → prénom. */
        public final Map<String, String> owners = new HashMap<>();
        /** 1.19.0 : codes-barres probables des tickets surveillés (code sans zéros de tête → nom du produit). */
        public final Map<String, String> tickets = new java.util.LinkedHashMap<>();
        public Config(List<String> products, List<String> keys, Map<String, String> labels, List<ApprocheRules.Brand> brands, List<String> cats) {
            for (String p : products) { String k = stripZ(p); if (!k.isEmpty()) this.products.add(k); }
            this.keys.addAll(keys);
            this.labels = labels;
            this.brands = brands;
            for (String c : cats) { String n = ApprocheRules.norm(c); if (!n.isEmpty()) this.cats.add(n); }
        }
        public boolean empty() { return products.isEmpty() && scans.isEmpty() && names.isEmpty() && keys.isEmpty() && cats.isEmpty() && foyer.isEmpty() && tickets.isEmpty(); }
        /** Codes à chercher dans l'index Europe + hors UE : produits suivis, scans récents, tickets. */
        public boolean hasCodes() { return !products.isEmpty() || !scans.isEmpty() || !tickets.isEmpty(); }
        public Config ticket(String code, String name) {
            String k = stripZ(code);
            if (!k.isEmpty() && !tickets.containsKey(k)) tickets.put(k, name == null ? "" : name);
            return this;
        }
        /** Scans récents (hors produits suivis) ; codes article calculés pour les deux listes. */
        public Config scans(List<String> codes) {
            for (String p : codes) { String k = stripZ(p); if (!k.isEmpty() && !products.contains(k)) scans.add(k); }
            variables.clear();
            for (String k : products) { String v = variableKey(k); if (!v.isEmpty()) variables.add(v); }
            for (String k : scans) { String v = variableKey(k); if (!v.isEmpty()) variables.add(v); }
            return this;
        }
        public String label(String key) {
            String l = labels == null ? null : labels.get(key);
            return l == null || l.isEmpty() ? key : l;
        }
    }

    public static final class Hit {
        public final Recall recall;
        public final String why, key;
        /** Proche à qui est le produit, "" si c'est le mien. */
        public final String who;
        public Hit(Recall r, String why, String key) { this(r, why, key, ""); }
        public Hit(Recall r, String why, String key, String who) { this.recall = r; this.why = why; this.key = key; this.who = who == null ? "" : who; }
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

    /* ---------- Détection renforcée (mêmes règles que core.js 1.14.0) ---------- */

    public static boolean validGTIN(String code) {
        if (code == null || !code.matches("\\d{8}|\\d{12,14}")) return false;
        int sum = 0, n = code.length();
        for (int i = n - 2, j = 0; i >= 0; i--, j++) sum += (code.charAt(i) - '0') * (j % 2 == 0 ? 3 : 1);
        return (10 - sum % 10) % 10 == code.charAt(n - 1) - '0';
    }

    /** Code article d'une étiquette à prix ou poids variable (EAN-13 commençant par 2, ou 02 depuis la 1.25.1), "" sinon. */
    public static String variableKey(String code) {
        String k = balance(code);
        return !k.isEmpty() && validGTIN(k) ? k.substring(0, 7) : "";
    }

    static String balance(String code) {
        String k = stripZ(code);
        if (k.length() == 12) k = "0" + k;
        if (k.length() != 13 || !(k.startsWith("2") || k.startsWith("02"))) return "";
        return (k.charAt(0) == '0' ? k.substring(2, 7) : k.substring(1, 7)).matches("0+") ? "" : k;
    }

    /** Code article cité par une fiche : aussi un modèle au prix à zéro, sans clé juste (« 0207511000000 »). Comme articleKey() dans core.js. */
    public static String articleKey(String code) {
        String k = balance(code);
        return !k.isEmpty() && (validGTIN(k) || k.startsWith("00000", 7)) ? k.substring(0, 7) : "";
    }

    private static final Pattern BROAD = Pattern.compile(
        "\\b(tous|toutes|ensemble|france entiere|grandes? surfaces?|gms|nombreux|divers|multiples|reseaux?)\\b");

    /** Même règle que isBroad() : distribution large ou non précisée. */
    public static boolean isBroad(String distrib) {
        String n = ApprocheRules.norm(distrib);
        return n.isEmpty() || BROAD.matcher(n).find();
    }

    /** Mots comme words() dans core.js : chiffres et lettres séparés. */
    static String[] words(String s) {
        return ApprocheRules.norm(s).replaceAll("(\\d)([a-z])", "$1 $2").replaceAll("([a-z])(\\d)", "$1 $2").split(" ");
    }

    static void tokens(Recall r, Config c) {
        if (r.tokAll != null) return;
        List<String> all = new ArrayList<>(), brand = new ArrayList<>();
        for (String w : words(r.title + " " + r.brand + " " + r.models)) {
            if (w.length() >= 3 && !w.matches("\\d+") && !c.stop.contains(w) && !all.contains(w)) all.add(w);
        }
        for (String w : words(r.brand)) if (w.length() >= 3 && !c.stop.contains(w)) brand.add(w);
        r.tokAll = all; r.tokBrand = brand;
    }

    static boolean tokMatch(String a, String b) {
        if (a.equals(b)) return true;
        if (a.length() < 3 || b.length() < 3) return false;
        return a.length() < b.length() ? b.startsWith(a) : a.startsWith(b);
    }

    private static boolean anyMatch(String t, List<String> list) {
        for (String x : list) if (tokMatch(t, x)) return true;
        return false;
    }

    /** Même règle que nameScore() : { niveau (2 forte, 1 possible), score } ou null. */
    public static double[] nameScore(Name e, Recall r, Config c) {
        if (e == null || e.t.isEmpty()) return null;
        if (e.c && !r.gtins.isEmpty()) return null;
        tokens(r, c);
        if (r.tokAll.isEmpty()) return null;
        if (!e.b.isEmpty() && !r.tokBrand.isEmpty()) {
            boolean same = false;
            for (String w : e.b) if (anyMatch(w, r.tokBrand)) { same = true; break; }
            if (!same) return null;
        }
        double tot = 0, got = 0, rtot = 0, rgot = 0;
        boolean brandHit = false;
        for (int i = 0; i < e.t.size(); i++) {
            String t = e.t.get(i);
            double w = i < e.w.size() ? e.w.get(i) : 1;
            tot += w;
            if (anyMatch(t, r.tokAll)) {
                got += w;
                if (anyMatch(t, r.tokBrand)) brandHit = true;
            }
        }
        for (String x : r.tokAll) {
            double w = c.weak.contains(x) ? 0.5 : 1;
            rtot += w;
            if (anyMatch(x, e.t)) rgot += w;
        }
        double ratio = Math.max(got / tot, rtot > 0 ? rgot / rtot : 0);
        boolean ok = (got >= 2 && ratio >= 0.6) || (!e.c && e.t.size() == 1 && e.t.get(0).length() >= 4 && got >= 1);
        if (!ok) return null;
        return new double[] { brandHit && got >= 2 ? 2 : 1, got + ratio };
    }

    private static boolean soldInShops(Recall r, Config c) {
        if (c.shops.isEmpty()) return true;
        for (String k : c.shops) if (soldAt(r.distrib, k, c.brands)) return true;
        return isBroad(r.distrib);
    }

    /**
     * Raison de l'alerte, ou null : produit suivi, scan récent, code article, foyer, nom proche, enseigne, catégorie.
     */
    public static Hit match(Recall r, Config c) {
        Hit proche = null;
        for (String g : r.gtins) {
            if (!c.products.contains(stripZ(g))) continue;
            String who = c.owners.get(stripZ(g));
            if (who == null || who.isEmpty()) return new Hit(r, PRODUIT, ""); // un des miens passe d'abord
            if (proche == null) proche = new Hit(r, PRODUIT, "", who);
        }
        if (proche != null) return proche;
        for (String g : r.gtins) if (c.scans.contains(stripZ(g))) return new Hit(r, SCAN, "");
        for (String g : r.gtins) { String n = c.tickets.get(stripZ(g)); if (n != null) return new Hit(r, TICKET, n); }
        if (!c.variables.isEmpty() && soldInShops(r, c)) {
            for (String g : r.gtins) { String v = articleKey(g); if (!v.isEmpty() && c.variables.contains(v)) return new Hit(r, VARIABLE, ""); }
        }
        for (Member m : c.foyer) for (Rule ru : m.rules) if (ru.test(r)) return new Hit(r, FOYER, m.name);
        Name best = null;
        double bv = -1;
        for (Name e : c.names) { double[] s = nameScore(e, r, c); if (s != null && s[1] > bv) { bv = s[1]; best = e; } }
        if (best != null) return new Hit(r, NOM, best.n, c.owners.get(best.n));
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
            int pa = rank(a.why), pb = rank(b.why);
            if (pa != pb) return pa - pb;
            return Long.compare(b.recall.at, a.recall.at);
        });
        return out;
    }

    /**
     * 1.19.0 : alertes européennes et hors UE (index des codes-barres) qui portent un code suivi, scanné ou
     * reconnu sur un ticket, jamais annoncées. Raison « europe » ou « monde », clé = pays.
     */
    public static List<Hit> shared(List<Recall> items, Config c, Set<String> known) {
        List<Hit> out = new ArrayList<>();
        Set<String> ids = new LinkedHashSet<>();
        for (Recall r : items) {
            if (r.id.isEmpty() || known.contains(r.id) || !ids.add(r.id)) continue;
            String why = r.id.startsWith("eu-") ? EUROPE : MONDE;
            for (String g : r.gtins) {
                String k = stripZ(g);
                if (c.products.contains(k) || c.scans.contains(k) || c.tickets.containsKey(k)) { out.add(new Hit(r, why, r.pays)); break; }
            }
        }
        return out;
    }

    static int rank(String why) {
        if (PRODUIT.equals(why) || SCAN.equals(why) || EUROPE.equals(why) || MONDE.equals(why)) return 0;
        if (FOYER.equals(why) || VARIABLE.equals(why) || NOM.equals(why) || TICKET.equals(why)) return 1;
        return 2;
    }

    public static long newest(List<Recall> recs, long prev) {
        long n = prev;
        for (Recall r : recs) if (r.at > n) n = r.at;
        return n;
    }

    /* ---------- Textes (mêmes formules que whyText() dans app.js) ---------- */

    public static String title(Hit h, Config c) {
        if (!h.who.isEmpty() && PRODUIT.equals(h.why)) return "Un produit " + deNom(h.who) + " est rappelé";
        if (!h.who.isEmpty() && NOM.equals(h.why)) return "Rappel possible : un produit " + deNom(h.who);
        if (MONDE.equals(h.why)) return "Un de vos produits est rappelé hors de l’Union européenne";
        if (EUROPE.equals(h.why)) return "Un de vos produits est signalé dangereux en Europe";
        if (PRODUIT.equals(h.why)) return "Un de vos produits est rappelé";
        if (SCAN.equals(h.why)) return "Un produit que vous avez scanné est rappelé";
        if (FOYER.equals(h.why)) return "Rappel important pour " + h.key;
        if (VARIABLE.equals(h.why)) return "Rappel possible : un de vos produits pesés ou à la coupe";
        if (NOM.equals(h.why)) return "Rappel possible : même nom qu’un de vos produits";
        if (TICKET.equals(h.why)) return "Un rappel pourrait concerner un de vos achats";
        if (ENSEIGNE.equals(h.why)) return "Nouveau rappel chez " + c.label(h.key);
        return "Nouveau rappel : " + h.recall.cat;
    }

    /** Texte de la notification (même formule que hitBody() dans core.js). */
    public static String body(Hit h) {
        if (TICKET.equals(h.why) && !h.key.isEmpty()) return h.recall.title + " · sur votre ticket : " + h.key;
        if ((EUROPE.equals(h.why) || MONDE.equals(h.why)) && !h.key.isEmpty()) return h.recall.title + " · " + (MONDE.equals(h.why) ? "rappelé : " : "signalé par : ") + h.key;
        return h.recall.title + (NOM.equals(h.why) && !h.key.isEmpty() ? (h.who.isEmpty() ? " · votre produit : " : " · produit : ") + h.key : "");
    }

    /** « de Maman », « d’Arnaud » (même règle que deNom() dans core.js). */
    static String deNom(String name) {
        return (ApprocheRules.norm(name).matches("[aeiouyh].*") ? "d’" : "de ") + name;
    }

        public static String summaryTitle(List<Hit> hits) {
        boolean prod = false, foyer = false;
        for (Hit h : hits) { if (PRODUIT.equals(h.why) || SCAN.equals(h.why) || EUROPE.equals(h.why) || MONDE.equals(h.why)) prod = true; if (FOYER.equals(h.why)) foyer = true; }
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
