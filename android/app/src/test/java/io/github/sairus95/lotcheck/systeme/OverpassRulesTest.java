package io.github.sairus95.lotcheck.systeme;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class OverpassRulesTest {
    @Test public void serveursDistincts() {
        Set<String> hosts = new HashSet<>();
        for (String s : OverpassRules.SERVERS) {
            assertTrue(s.startsWith("https://"));
            hosts.add(s.split("/")[2]);
        }
        assertEquals(OverpassRules.SERVERS.length, hosts.size());
        // kumi.systems est un autre nom de private.coffee : jamais les deux.
        assertFalse(hosts.contains("overpass.kumi.systems"));
        assertTrue(OverpassRules.SERVERS[0].contains("openstreetmap.fr"));
        assertTrue(OverpassRules.regional(OverpassRules.SERVERS[0]));
        assertFalse(OverpassRules.regional("https://overpass-api.de/api/interpreter"));
    }

    @Test public void nouvelEssaiSeulementSiSature() {
        for (int c : Arrays.asList(429, 502, 503, 504)) assertTrue(OverpassRules.retryable(c));
        for (int c : Arrays.asList(400, 404, 406, 500)) assertFalse(OverpassRules.retryable(c));
    }

    @Test public void reponses() {
        OverpassRules.Answer ok = OverpassRules.read("﻿ {\"version\":0.6,\"elements\":[{\"type\":\"node\",\"id\":1}]}");
        assertNull(ok.error);
        assertFalse(ok.empty);
        assertTrue(ok.json.startsWith("{"));

        assertTrue(OverpassRules.read("{\"version\":0.6,\"elements\": [ ]}").empty);

        OverpassRules.Answer html = OverpassRules.read("<!DOCTYPE HTML><html><head><title>500 Internal Server Error</title></head><body><h1>Internal Server Error</h1></body></html>");
        assertNull(html.json);
        assertTrue(html.error, html.error.startsWith("réponse illisible (500 Internal Server Error"));

        OverpassRules.Answer late = OverpassRules.read("{\"elements\":[],\"remark\":\"runtime error: Query timed out in \\\"query\\\" at line 1 after 26 seconds.\"}");
        assertEquals("serveur saturé (délai dépassé)", late.error);

        assertEquals("réponse illisible (vide)", OverpassRules.read("").error);
        assertEquals("réponse illisible (vide)", OverpassRules.read(null).error);
    }

    @Test public void extraitCourt() {
        String s = OverpassRules.snippet("<p>" + new String(new char[200]).replace('\0', 'a') + "</p>");
        assertTrue(s.length() <= 60);
        assertTrue(s.endsWith("…"));
        assertEquals("Too many requests", OverpassRules.snippet("<html><style>p{}</style><p>Too   many requests</p></html>"));
    }
}
