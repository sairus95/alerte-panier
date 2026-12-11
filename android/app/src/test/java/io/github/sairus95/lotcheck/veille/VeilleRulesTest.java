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
}
