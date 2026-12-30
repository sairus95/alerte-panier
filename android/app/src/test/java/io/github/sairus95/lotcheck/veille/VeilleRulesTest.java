package io.github.sairus95.lotcheck.veille;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.BeforeClass;
import org.junit.Test;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import io.github.sairus95.lotcheck.approche.ApprocheRules;

/** Veille application fermée. Enseignes : enseignes.tsv, généré depuis core.js (tests/approche.test.js). */
public class VeilleRulesTest {
    static List<ApprocheRules.Brand> BRANDS = new ArrayList<>();

    @BeforeClass
    public static void load() throws Exception {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                VeilleRulesTest.class.getClassLoader().getResourceAsStream("enseignes.tsv"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                String[] p = line.split("\t");
                if (p.length == 3) BRANDS.add(new ApprocheRules.Brand(p[0], p[1], p[2]));
            }
        }
    }

    static VeilleRules.Config cfg(List<String> products, List<String> keys, List<String> cats) {
        Map<String, String> labels = new HashMap<>();
        labels.put("carrefour", "Carrefour");
        labels.put("x:epicerie du coin", "Epicerie Du Coin");
        return new VeilleRules.Config(products, keys, labels, BRANDS, cats);
    }

    static VeilleRules.Recall rec(String id, String date, String distrib, String cat, String ident) {
        return new VeilleRules.Recall(id, "fromage frais " + id, date, distrib, cat, VeilleRules.gtins(null, ident));
    }

    @Test public void datesDeLApi() {
        long t = VeilleRules.parseDate("2026-12-10T08:15:00+00:00");
        assertEquals(t, VeilleRules.parseDate("2026-12-10T09:15:00+01:00"));
        assertEquals(t, VeilleRules.parseDate("2026-12-10T08:15:00Z"));
        assertEquals(t, VeilleRules.parseDate("2026-12-10T08:15:00.5Z")); // fraction ignorée
        assertEquals("2026-12-10T08:15:00+00:00", VeilleRules.iso(t));
        assertTrue(VeilleRules.parseDate("2026-12-10") > 0);
        assertEquals(0, VeilleRules.parseDate("hier"));
        assertEquals(0, VeilleRules.parseDate(null));
    }

    @Test public void codesBarresDeLaFiche() {
        // Format officiel GTIN$lot$type de date$date1$date2, produits séparés par « | » ; jamais un lot.
        List<String> g = VeilleRules.gtins(null, "3760289220694$ken134f$non concerné$$|03017620422003$L2412$DLC$2026-12-01$ | $123456789012$$$");
        assertEquals(Arrays.asList("3760289220694", "3017620422003"), g);
        assertEquals(Arrays.asList("3017620422003"), VeilleRules.gtins("3017620422003", ""));
    }

    @Test public void produitDUnProche() {
        VeilleRules.Config c = cfg(Arrays.asList("03017620422003", "3760289220694"), Collections.<String>emptyList(), Collections.<String>emptyList());
        c.owners.put("3017620422003", "Maman");
        VeilleRules.Hit h = VeilleRules.match(rec("1", "2026-12-10", "Lidl", "alimentation", "3017620422003$L1$$$"), c);
        assertEquals("Un produit de Maman est rappelé", VeilleRules.title(h, c));
        c.owners.put("3017620422003", "Hélène");
        h = VeilleRules.match(rec("1", "2026-12-10", "Lidl", "alimentation", "3017620422003$L1$$$"), c);
        assertEquals("Un produit d’Hélène est rappelé", VeilleRules.title(h, c));
        // Même fiche, un de mes produits aussi : le titre habituel.
        h = VeilleRules.match(rec("2", "2026-12-10", "Lidl", "alimentation", "3017620422003$L1$$$|3760289220694$L2$$$"), c);
        assertEquals("Un de vos produits est rappelé", VeilleRules.title(h, c));
    }

    @Test public void produitSuiviAvantEnseigneEtCategorie() {
        VeilleRules.Config c = cfg(Arrays.asList("03017620422003"), Arrays.asList("carrefour"), Arrays.asList("Alimentation"));
        VeilleRules.Hit h = VeilleRules.match(rec("1", "2026-12-10", "Carrefour", "alimentation", "3017620422003$L1$$$"), c);
        assertEquals(VeilleRules.PRODUIT, h.why);
        assertEquals("Un de vos produits est rappelé", VeilleRules.title(h, c));
        h = VeilleRules.match(rec("2", "2026-12-10", "Carrefour Market, Leclerc", "Hygiène-Beauté", ""), c);
        assertEquals(VeilleRules.ENSEIGNE, h.why);
        assertEquals("Nouveau rappel chez Carrefour", VeilleRules.title(h, c));
        h = VeilleRules.match(rec("3", "2026-12-10", "Lidl", "alimentation", ""), c);
        assertEquals(VeilleRules.CATEGORIE, h.why);
        assertEquals("Nouveau rappel : Alimentation", VeilleRules.title(h, c));
        assertNull(VeilleRules.match(rec("4", "2026-12-10", "Lidl", "Jouets", ""), c));
    }

    @Test public void enseigneInconnueParSonNom() {
        VeilleRules.Config c = cfg(Collections.<String>emptyList(), Arrays.asList("x:epicerie du coin"), Collections.<String>emptyList());
        assertTrue(VeilleRules.soldAt("Épicerie du Coin (Lyon)", "x:epicerie du coin", BRANDS));
        assertFalse(VeilleRules.soldAt("Grande épicerie", "x:epicerie du coin", BRANDS));
        assertEquals("Nouveau rappel chez Epicerie Du Coin", VeilleRules.title(VeilleRules.match(rec("5", "2026-12-10", "epicerie du coin", "", ""), c), c));
    }

    @Test public void seulementLesNouvellesFichesJamaisDeuxFois() {
        VeilleRules.Config c = cfg(Collections.<String>emptyList(), Arrays.asList("carrefour"), Collections.<String>emptyList());
        long after = VeilleRules.parseDate("2026-12-10T08:00:00+00:00");
        List<VeilleRules.Recall> recs = Arrays.asList(
            rec("a", "2026-12-10T07:00:00+00:00", "Carrefour", "", ""),  // trop ancienne
            rec("b", "2026-12-10T09:00:00+00:00", "Carrefour", "", ""),
            rec("c", "2026-12-10T10:00:00+00:00", "Carrefour", "", ""),  // déjà vue par l'application
            rec("d", "2026-12-10T11:00:00+00:00", "Lidl", "", ""),       // ne concerne pas l'utilisateur
            rec("b", "2026-12-10T09:00:00+00:00", "Carrefour", "", ""),  // doublon
            rec("e", "2026-12-10T12:00:00+00:00", "Carrefour", "", "3017620422003$$$$"));
        List<VeilleRules.Hit> hits = VeilleRules.select(recs, c, after, new HashSet<>(Arrays.asList("c")));
        assertEquals(2, hits.size());
        assertEquals("e", hits.get(0).recall.id); // la plus récente d'abord
        assertEquals("b", hits.get(1).recall.id);
        assertEquals(VeilleRules.parseDate("2026-12-10T12:00:00+00:00"), VeilleRules.newest(recs, after));
    }

    @Test public void produitsSuivisEnPremierEtSynthese() {
        VeilleRules.Config c = cfg(Arrays.asList("3017620422003"), Arrays.asList("carrefour"), Collections.<String>emptyList());
        List<VeilleRules.Recall> recs = Arrays.asList(
            rec("1", "2026-12-10T12:00:00+00:00", "Carrefour", "", ""),
            rec("2", "2026-12-10T11:00:00+00:00", "Carrefour", "", ""),
            rec("3", "2026-12-10T09:00:00+00:00", "Auchan", "", "3017620422003$$$$"),
            rec("4", "2026-12-10T10:00:00+00:00", "Carrefour", "", ""),
            rec("5", "2026-12-10T08:30:00+00:00", "Carrefour", "", ""));
        List<VeilleRules.Hit> hits = VeilleRules.select(recs, c, 0, new HashSet<String>());
        assertEquals("3", hits.get(0).recall.id);
        assertEquals("5 nouveaux rappels vous concernent, dont un de vos produits", VeilleRules.summaryTitle(hits));
        assertTrue(VeilleRules.summaryBody(hits).endsWith("…"));
    }

    @Test public void rienASurveiller() {
        assertTrue(cfg(Collections.<String>emptyList(), Collections.<String>emptyList(), Collections.<String>emptyList()).empty());
        assertFalse(cfg(Arrays.asList("0"), Collections.<String>emptyList(), Arrays.asList("Alimentation")).products.contains(""));
    }

    /** Règles du foyer : mêmes résultats qu'en JavaScript (foyer-cas.tsv, écrit par tests/foyer.test.js). */
    @Test public void foyerCommeEnJavaScript() throws Exception {
        int n = 0, ok = 0;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                VeilleRulesTest.class.getClassLoader().getResourceAsStream("foyer-cas.tsv"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                String[] p = line.split("\t", -1);
                if (p.length != 5) continue;
                VeilleRules.Rule rule = new VeilleRules.Rule(Arrays.asList(p[0].split("\u001f")), p[1]);
                VeilleRules.Recall rec = new VeilleRules.Recall("1", "t", "2026-12-10", "", "", null);
                rec.risk = p[2]; rec.all = p[3];
                boolean want = "1".equals(p[4]);
                assertEquals(line, want, rule.test(rec));
                n++; if (want) ok++;
            }
        }
        assertTrue(n > 20);
        assertTrue(ok > 5);
    }

    @Test public void foyerPrioritaireApresLesProduits() {
        VeilleRules.Config c = cfg(Arrays.asList("3017620422003"), Arrays.asList("carrefour"), Collections.<String>emptyList());
        c.foyer.add(new VeilleRules.Member("Léa", Arrays.asList(new VeilleRules.Rule(Arrays.asList("\\blisteri"), "all"))));
        VeilleRules.Recall lis = new VeilleRules.Recall("9", "fromage au lait cru", "2026-12-10T10:00:00+00:00", "Carrefour", "Alimentation", null)
            .texts("Présence de Listeria monocytogenes", "Listériose", "", "", "");
        VeilleRules.Hit h = VeilleRules.match(lis, c);
        assertEquals(VeilleRules.FOYER, h.why);
        assertEquals("Rappel important pour Léa", VeilleRules.title(h, c));
        List<VeilleRules.Hit> hits = VeilleRules.select(Arrays.asList(
            rec("1", "2026-12-10T12:00:00+00:00", "Carrefour", "", ""), lis), c, 0, new HashSet<String>());
        assertEquals("9", hits.get(0).recall.id); // foyer avant enseigne
        assertFalse(VeilleRules.summaryTitle(hits).isEmpty());
    }

    /* ---------- Détection renforcée (1.14.0) ---------- */

    /** Correspondance par le nom : mêmes résultats qu'en JavaScript (noms-cas.tsv, écrit par tests/detection.test.js). */
    @Test public void nomsCommeEnJavaScript() throws Exception {
        VeilleRules.Config c = cfg(Collections.<String>emptyList(), Collections.<String>emptyList(), Collections.<String>emptyList());
        int n = 0, hits = 0;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                VeilleRulesTest.class.getClassLoader().getResourceAsStream("noms-cas.tsv"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                String[] p = line.split("\t", -1);
                if (p[0].equals("#stop")) { c.stop.addAll(Arrays.asList(p[1].split(" "))); continue; }
                if (p[0].equals("#weak")) { c.weak.addAll(Arrays.asList(p[1].split(" "))); continue; }
                if (p.length != 11) continue;
                List<Double> w = new ArrayList<>();
                for (String x : p[2].split(" ")) w.add(Double.parseDouble(x));
                VeilleRules.Name e = new VeilleRules.Name(p[0], Arrays.asList(p[1].split(" ")), w,
                    p[3].isEmpty() ? Collections.<String>emptyList() : Arrays.asList(p[3].split(" ")), "1".equals(p[4]));
                List<String> g = new ArrayList<>();
                for (int i = 0; i < Integer.parseInt(p[8]); i++) g.add("3017620422003");
                VeilleRules.Recall rec = new VeilleRules.Recall("1", p[5], "2026-12-10", "", "", g).products(p[6], p[7]);
                double[] got = VeilleRules.nameScore(e, rec, c);
                int want = Integer.parseInt(p[9]);
                assertEquals(line, want, got == null ? 0 : (int) got[0]);
                if (got != null) assertEquals(line, Double.parseDouble(p[10]), got[1], 1e-4);
                n++; if (want > 0) hits++;
            }
        }
        assertTrue(n > 50);
        assertTrue(hits > 5);
    }

    @Test public void codeArticleDesEtiquettesDeBalance() {
        assertEquals("2123456", VeilleRules.variableKey("2123456000009"));
        assertEquals("2123456", VeilleRules.variableKey("2123456018905"));
        assertEquals("", VeilleRules.variableKey("3017620422003"));
        assertEquals("", VeilleRules.variableKey("2123456000002")); // clé fausse
        assertEquals("", VeilleRules.variableKey("2000000012346")); // code article tout à zéro
        // 1.25.1 : préfixe 02 ; la fiche cite un modèle au prix à zéro, sans clé juste.
        assertEquals("0207511", VeilleRules.variableKey("0207511004330"));
        assertEquals("", VeilleRules.variableKey("0207511000000"));
        assertEquals("0207511", VeilleRules.articleKey("0207511000000"));
        assertEquals("", VeilleRules.articleKey("3017620400000"));
        assertEquals("", VeilleRules.articleKey("0200000000000"));
        assertTrue(VeilleRules.validGTIN("3017620422003"));
        assertTrue(VeilleRules.isBroad(""));
        assertTrue(VeilleRules.isBroad("Tous distributeurs"));
        assertFalse(VeilleRules.isBroad("Lidl"));
    }

    @Test public void scanCodeArticleEtNom() {
        VeilleRules.Config c = cfg(Arrays.asList("3017620422003", "2123456018905"), Arrays.asList("carrefour"), Collections.<String>emptyList());
        c.scans(Arrays.asList("5000112637922", "3017620422003"));
        assertEquals(new HashSet<>(Arrays.asList("5000112637922")), c.scans);
        c.shops.add("carrefour");
        c.stop.addAll(Arrays.asList("de", "la", "a"));
        c.names.add(new VeilleRules.Name("comté", Arrays.asList("comte"), Arrays.asList(1.0), Collections.<String>emptyList(), false));
        VeilleRules.Hit h = VeilleRules.match(rec("s", "2026-12-10", "Lidl", "", "5000112637922$$$$"), c);
        assertEquals(VeilleRules.SCAN, h.why);
        assertEquals("Un produit que vous avez scanné est rappelé", VeilleRules.title(h, c));
        h = VeilleRules.match(rec("v", "2026-12-10", "Carrefour", "", "2123456000009$$$$"), c);
        assertEquals(VeilleRules.VARIABLE, h.why);
        assertEquals(VeilleRules.VARIABLE, VeilleRules.match(rec("v2", "2026-12-10", "Tous distributeurs", "", "2123456000009$$$$"), c).why);
        assertNull(VeilleRules.match(rec("v3", "2026-12-10", "Lidl", "", "2123456000009$$$$"), c)); // code interne d'une autre enseigne
        VeilleRules.Recall coupe = new VeilleRules.Recall("n", "Comté AOP à la coupe", "2026-12-10", "Lidl", "Alimentation", null).products("Fromagerie", "");
        h = VeilleRules.match(coupe, c);
        assertEquals(VeilleRules.NOM, h.why);
        assertEquals("comté", h.key);
        assertEquals("Rappel possible : même nom qu’un de vos produits", VeilleRules.title(h, c));
        assertEquals("Comté AOP à la coupe · votre produit : comté", VeilleRules.body(h));
        assertFalse(c.empty());
        List<VeilleRules.Hit> hits = VeilleRules.select(Arrays.asList(coupe, rec("e", "2026-12-10T12:00:00+00:00", "Carrefour", "", ""),
            rec("s", "2026-12-10T09:00:00+00:00", "Lidl", "", "5000112637922$$$$")), c, 0, new HashSet<String>());
        assertEquals("s", hits.get(0).recall.id);  // scan avec les produits suivis
        assertEquals("n", hits.get(1).recall.id);  // nom avant enseigne
        assertTrue(VeilleRules.summaryTitle(hits).endsWith("dont un de vos produits"));
    }

    /* ---------- 1.19.0 : tickets, Europe et hors UE ---------- */

    @Test public void produitDuTicketReconnuDansUnRappel() {
        VeilleRules.Config c = cfg(Collections.<String>emptyList(), Collections.<String>emptyList(), Collections.<String>emptyList());
        c.ticket("05010677850100", "Bacardi Carta Blanca 70 cl – Bacardi");
        assertFalse(c.empty());
        assertTrue(c.hasCodes());
        VeilleRules.Hit h = VeilleRules.match(rec("1", "2026-12-10", "France entière", "alimentation", "5010677850100$L1$$$"), c);
        assertEquals(VeilleRules.TICKET, h.why);
        assertEquals("Un rappel pourrait concerner un de vos achats", VeilleRules.title(h, c));
        assertEquals("Fromage frais 1 · sur votre ticket : Bacardi Carta Blanca 70 cl – Bacardi", VeilleRules.body(h));
        // Produit suivi d'abord, ticket ensuite.
        VeilleRules.Config c2 = cfg(Arrays.asList("5010677850100"), Collections.<String>emptyList(), Collections.<String>emptyList());
        c2.ticket("5010677850100", "Bacardi");
        assertEquals(VeilleRules.PRODUIT, VeilleRules.match(rec("1", "2026-12-10", "", "", "5010677850100$$$$"), c2).why);
    }

    @Test public void alertesEuropeEtHorsUE() {
        VeilleRules.Config c = cfg(Arrays.asList("3017620422003"), Collections.<String>emptyList(), Collections.<String>emptyList());
        c.scans(Arrays.asList("7079317191322"));
        c.ticket("850036694694", "Cookie dough bites");
        VeilleRules.Recall eu = new VeilleRules.Recall("eu-SR-03572-26", "Station de recharge — JATRHG", "", "", "", Arrays.asList("7079317191322"));
        eu.pays = "France";
        VeilleRules.Recall us = new VeilleRules.Recall("monde-US-FDA-H-0239-2027", "Cookie Dough Bites — Hackney", "", "", "", Arrays.asList("850036694694"));
        us.pays = "États-Unis";
        VeilleRules.Recall other = new VeilleRules.Recall("monde-CA-1", "Autre produit", "", "", "", Arrays.asList("1234567890128"));
        VeilleRules.Recall seen = new VeilleRules.Recall("eu-A-1", "Déjà vu", "", "", "", Arrays.asList("3017620422003"));
        List<VeilleRules.Hit> hits = VeilleRules.shared(Arrays.asList(eu, us, other, seen), c, new HashSet<>(Arrays.asList("eu-A-1")));
        assertEquals(2, hits.size());
        assertEquals(VeilleRules.EUROPE, hits.get(0).why);
        assertEquals("Un de vos produits est signalé dangereux en Europe", VeilleRules.title(hits.get(0), c));
        assertEquals("Station de recharge — JATRHG · signalé par : France", VeilleRules.body(hits.get(0)));
        assertEquals(VeilleRules.MONDE, hits.get(1).why);
        assertEquals("Un de vos produits est rappelé hors de l’Union européenne", VeilleRules.title(hits.get(1), c));
        assertEquals("Cookie Dough Bites — Hackney · rappelé : États-Unis", VeilleRules.body(hits.get(1)));
        assertTrue(VeilleRules.summaryTitle(hits).endsWith("dont un de vos produits"));
        // Sans code à chercher : l'index n'est pas téléchargé.
        assertFalse(cfg(Collections.<String>emptyList(), Arrays.asList("carrefour"), Collections.<String>emptyList()).hasCodes());
    }
}
