package io.github.sairus95.lotcheck.approche;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.BeforeClass;
import org.junit.Test;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

/** Règles de l'alerte à l'approche. Enseignes : enseignes.tsv, généré depuis core.js (tests/approche.test.js). */
public class ApprocheRulesTest {
    static List<ApprocheRules.Brand> BRANDS = new ArrayList<>();
    static final long NOW = 1_765_000_000_000L;
    static final double LAT = 48.8566, LON = 2.3522;

    @BeforeClass
    public static void load() throws Exception {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                ApprocheRulesTest.class.getClassLoader().getResourceAsStream("enseignes.tsv"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                if (line.isEmpty()) continue;
                String[] p = line.split("\t");
                BRANDS.add(new ApprocheRules.Brand(p[0], p[1], p[2]));
            }
        }
    }

    static Map<String, ApprocheRules.Summary> sum() {
        Map<String, ApprocheRules.Summary> m = new HashMap<>();
        m.put("carrefour", new ApprocheRules.Summary("Carrefour", 2, 4, Arrays.asList("Fromage A", "Steak B")));
        m.put("lidl", new ApprocheRules.Summary("Lidl", 1, 4, Arrays.asList("Jouet C")));
        m.put("auchan", new ApprocheRules.Summary("Auchan", 0, 4, new ArrayList<>()));
        return m;
    }

    static ApprocheRules.Store store(String id, String key, double dLat) {
        return new ApprocheRules.Store(id, "Magasin " + id, key, "", LAT + dLat, LON);
    }

    @Test public void toutesLesEnseignesCompilentEnJava() {
        assertTrue(BRANDS.size() > 30);
    }

    @Test public void normalisationCommeCoreJs() {
        assertEquals("intermarche super", ApprocheRules.norm("Intermarché  Super!"));
        assertEquals("e leclerc", ApprocheRules.norm("E.Leclerc"));
        assertEquals("", ApprocheRules.norm(null));
    }

    @Test public void enseigneDuMagasin() {
        // Mêmes cas que tests/approche.test.js
        assertEquals("carrefour", ApprocheRules.brandKey("", "Carrefour Market", BRANDS));
        assertEquals("leclerc", ApprocheRules.brandKey("E.Leclerc", "E.Leclerc Drive", BRANDS));
        assertEquals("systeme-u", ApprocheRules.brandKey("Super U", "", BRANDS));
        assertEquals("systeme-u", ApprocheRules.brandKey("", "U Express", BRANDS));
        assertEquals("intermarche", ApprocheRules.brandKey("Intermarché Super", "", BRANDS));
        assertEquals("monoprix", ApprocheRules.brandKey("Monop'", "", BRANDS));
        assertEquals("lidl", ApprocheRules.brandKey("Lidl", "Lidl", BRANDS));
        assertEquals("biocoop", ApprocheRules.brandKey("", "Biocoop Les Halles", BRANDS));
        assertEquals("", ApprocheRules.brandKey("", "Boulangerie du coin", BRANDS));
        // Marque inconnue mais nom reconnu
        assertEquals("carrefour", ApprocheRules.brandKey("Groupe X", "Carrefour City", BRANDS));
    }

    @Test public void selectionDesMagasinsConcernes() {
        List<ApprocheRules.Store> all = Arrays.asList(
            store("a", "carrefour", 0.010), store("b", "lidl", 0.002), store("c", "auchan", 0.001),
            store("d", "monoprix", 0.001), store("a", "carrefour", 0.010));
        List<ApprocheRules.Store> sel = ApprocheRules.select(all, LAT, LON, sum(), 95);
        assertEquals(2, sel.size()); // auchan (0 rappel) et monoprix (pas de rappel) exclus, doublon retiré
        assertEquals("b", sel.get(0).id); // le plus proche d'abord
        assertEquals("a", sel.get(1).id);
        assertEquals(1112, sel.get(1).dist, 5);
    }

    @Test public void limiteDuSystemeEtZoneDeSuivi() {
        List<ApprocheRules.Store> all = new ArrayList<>();
        for (int i = 0; i < 150; i++) all.add(store("s" + i, "carrefour", i * 0.0002));
        List<ApprocheRules.Store> sel = ApprocheRules.select(all, LAT, LON, sum(), 95);
        assertEquals(95, sel.size());
        float z = ApprocheRules.zoneRadius(sel, 95);
        assertTrue(z >= 500 && z <= 2000);
        assertTrue(z < sel.get(94).dist); // on recherche de nouveau avant de sortir de la zone couverte
        assertEquals(2000f, ApprocheRules.zoneRadius(sel.subList(0, 10), 95), 0.01);
    }

    @Test public void decisionDAlerte() {
        Map<String, ApprocheRules.Summary> m = sum();
        ApprocheRules.Store a = store("a", "carrefour", 0), a2 = store("a2", "carrefour", 0.05), l = store("l", "lidl", 0);
        Map<String, Long> ls = new HashMap<>(), lb = new HashMap<>();
        List<Long> sent = new ArrayList<>();
        long data = NOW - ApprocheRules.DAY;

        assertEquals(ApprocheRules.OK, ApprocheRules.decide(a, m.get("carrefour"), NOW, data, false, 1.2f, ls, lb, sent));
        assertEquals(ApprocheRules.OK, ApprocheRules.decide(a, m.get("carrefour"), NOW, data, false, -1f, ls, lb, sent)); // vitesse inconnue
        assertEquals("aucun-rappel", ApprocheRules.decide(a, m.get("auchan"), NOW, data, false, 1f, ls, lb, sent));
        assertEquals("aucun-rappel", ApprocheRules.decide(a, null, NOW, data, false, 1f, ls, lb, sent));
        assertEquals("liste-ancienne", ApprocheRules.decide(a, m.get("carrefour"), NOW, NOW - 31 * ApprocheRules.DAY, false, 1f, ls, lb, sent));
        assertEquals("liste-ancienne", ApprocheRules.decide(a, m.get("carrefour"), NOW, 0, false, 1f, ls, lb, sent));
        // En voiture devant le magasin : rien ; mais si l'on reste (DWELL), l'alerte part.
        assertEquals("trop-rapide", ApprocheRules.decide(a, m.get("carrefour"), NOW, data, false, 15f, ls, lb, sent));
        assertEquals(ApprocheRules.OK, ApprocheRules.decide(a, m.get("carrefour"), NOW, data, true, 15f, ls, lb, sent));

        ls.put("a", NOW - ApprocheRules.HOUR);
        lb.put("carrefour", NOW - ApprocheRules.HOUR);
        assertEquals("deja-magasin", ApprocheRules.decide(a, m.get("carrefour"), NOW, data, true, 1f, ls, lb, sent));
        assertEquals("deja-enseigne", ApprocheRules.decide(a2, m.get("carrefour"), NOW, data, true, 1f, ls, lb, sent));
        assertEquals(ApprocheRules.OK, ApprocheRules.decide(l, m.get("lidl"), NOW, data, true, 1f, ls, lb, sent));
        // Délais écoulés
        assertEquals(ApprocheRules.OK, ApprocheRules.decide(a2, m.get("carrefour"), NOW + 3 * ApprocheRules.HOUR, data, true, 1f, ls, lb, sent));
        assertEquals("deja-magasin", ApprocheRules.decide(a, m.get("carrefour"), NOW + 4 * ApprocheRules.HOUR, data, true, 1f, ls, lb, sent));
        assertEquals(ApprocheRules.OK, ApprocheRules.decide(a, m.get("carrefour"), NOW + 6 * ApprocheRules.HOUR, data, true, 1f, ls, lb, sent));
    }

    @Test public void quotaJournalier() {
        List<Long> sent = new ArrayList<>();
        for (int i = 0; i < 6; i++) sent = ApprocheRules.record(sent, NOW - i * ApprocheRules.HOUR);
        ApprocheRules.Store l = store("l", "lidl", 0);
        Map<String, Long> none = new HashMap<>();
        assertEquals("quota", ApprocheRules.decide(l, sum().get("lidl"), NOW, NOW, true, 1f, none, none, sent));
        assertEquals(ApprocheRules.OK, ApprocheRules.decide(l, sum().get("lidl"), NOW + 20 * ApprocheRules.HOUR, NOW, true, 1f, none, none, sent));
        // record oublie ce qui a plus de 24 h
        assertEquals(1, ApprocheRules.record(sent, NOW + 2 * ApprocheRules.DAY).size());
    }

    @Test public void texteDeLaNotification() {
        ApprocheRules.Store s = new ApprocheRules.Store("x", "Carrefour Market République", "carrefour", "", 0, 0);
        ApprocheRules.Summary m = sum().get("carrefour");
        assertEquals("Carrefour Market République à proximité", ApprocheRules.title(s));
        assertEquals("2 rappels en cours citent Carrefour. Vérifiez avant d'acheter.", ApprocheRules.body(m));
        assertEquals("1 rappel en cours cite Lidl. Vérifiez avant d'acheter.", ApprocheRules.body(sum().get("lidl")));
        String big = ApprocheRules.bigText(m, 1765065600000L, TimeZone.getTimeZone("Europe/Paris")); // 7 déc. 2025
        assertTrue(big, big.contains("\n• Fromage A\n• Steak B"));
        assertTrue(big, big.contains("4 rappels vendus partout ou sans magasin précisé"));
        assertTrue(big, big.contains("Rappels au 7 déc. · Source : RappelConso"));
        ApprocheRules.Summary many = new ApprocheRules.Summary("Lidl", 5, 0, Arrays.asList("A", "B", "C"));
        assertTrue(ApprocheRules.bigText(many, 0, TimeZone.getDefault()).contains("• et 2 autres"));
        assertEquals("Magasin à proximité", ApprocheRules.title(new ApprocheRules.Store("y", " ", "lidl", "", 0, 0)));
    }

    /* ---------- 1.19.0 : rappels en cours vérifiés à l'arrivée ---------- */

    /** Même résumé par enseigne qu'approche.js (approche-live-cas.tsv, écrit par tests/temps-reel.test.js). */
    @Test public void resumeCommeEnJavaScript() throws Exception {
        long now = 0;
        List<ApprocheRules.Brand> brands = new ArrayList<>();
        List<ApprocheRules.Rec> recs = new ArrayList<>();
        Map<String, String> want = new HashMap<>();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                ApprocheRulesTest.class.getClassLoader().getResourceAsStream("approche-live-cas.tsv"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                String[] p = line.split("\t", -1);
                if (p[0].equals("#now")) now = Long.parseLong(p[1]);
                else if (p[0].equals("#brand")) brands.add(new ApprocheRules.Brand(p[1], p[2], p[3]));
                else if (p[0].equals("#attendu")) want.put(p[1], p[2] + "|" + p[3] + "|" + p[4] + "|" + p[5]);
                else if (p.length == 4) recs.add(new ApprocheRules.Rec(p[0], p[1],
                    io.github.sairus95.lotcheck.veille.VeilleRules.parseDate(p[2]), io.github.sairus95.lotcheck.veille.VeilleRules.parseDate(p[3])));
            }
        }
        assertTrue(recs.size() >= 10 && brands.size() > 20 && want.size() >= 5);
        Map<String, ApprocheRules.Summary> got = ApprocheRules.summarize(recs, brands, now, TimeZone.getDefault());
        assertEquals(want.keySet(), got.keySet());
        for (Map.Entry<String, ApprocheRules.Summary> e : got.entrySet()) {
            ApprocheRules.Summary m = e.getValue();
            StringBuilder t = new StringBuilder();
            for (String x : m.titles) t.append(t.length() > 0 ? "|" : "").append(x);
            assertEquals(e.getKey(), want.get(e.getKey()), m.label + "|" + m.n + "|" + m.other + "|" + t);
        }
    }

    @Test public void requeteEtFinDeProcedure() {
        TimeZone tz = TimeZone.getTimeZone("Europe/Paris");
        java.util.Calendar c = java.util.Calendar.getInstance(tz);
        c.clear(); c.set(2026, 11, 19, 22, 30);
        long now = c.getTimeInMillis();
        assertEquals("date_de_fin_de_la_procedure_de_rappel >= date'2026-12-19' or date_publication >= date'2026-09-20'", ApprocheRules.liveWhere(now, tz));
        long d = ApprocheRules.DAY;
        assertTrue(!ApprocheRules.ended(new ApprocheRules.Rec("a", "", now - 120 * d, now + 5 * d), now, tz));  // procédure en cours
        assertTrue(ApprocheRules.ended(new ApprocheRules.Rec("b", "", now - 120 * d, now - 5 * d), now, tz));   // terminée
        assertTrue(ApprocheRules.ended(new ApprocheRules.Rec("c", "", now - 95 * d, 0), now, tz));             // sans fin, 95 jours
        assertTrue(!ApprocheRules.ended(new ApprocheRules.Rec("d", "", now - 10 * d, now - 30 * d), now, tz)); // fin incohérente
    }
}
