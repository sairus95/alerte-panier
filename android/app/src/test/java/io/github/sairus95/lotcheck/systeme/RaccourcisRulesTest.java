package io.github.sairus95.lotcheck.systeme;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class RaccourcisRulesTest {
    @Test public void liensDesWidgetsEtRaccourcis() {
        assertEquals("ticket", RaccourcisRules.action("lotcheck://ticket"));
        assertEquals("ticket", RaccourcisRules.action("LOTCHECK://Ticket/"));
        assertEquals("scanner", RaccourcisRules.action("lotcheck://scanner?source=widget"));
        assertNull(RaccourcisRules.action("lotcheck://alertes")); // lien de la veille, traité ailleurs
        assertNull(RaccourcisRules.action("https://exemple.fr/ticket"));
        assertNull(RaccourcisRules.action("lotcheck://effacer"));
        assertNull(RaccourcisRules.action(null));
    }
}
