package io.github.sairus95.lotcheck.systeme;

/**
 * Choix des serveurs Overpass et lecture des réponses, sans dépendance Android (testé par OverpassRulesTest).
 * Mêmes règles que AP.OVERPASS_SERVERS / AP.overpassAnswer dans core.js.
 *
 * Constats publics de 2026 : overpass-api.de répond souvent 502/504 quand il est saturé puis 200 au
 * second essai ; overpass.kumi.systems est un autre nom d'overpass.private.coffee (même machine, pages
 * d'erreur HTML) ; overpass.openstreetmap.fr ne couvre que la France ; maps.mail.ru (VK) est un autre
 * serveur mondial.
 */
public final class OverpassRules {
    private OverpassRules() {}

    public static final String[] SERVERS = {
        "https://overpass.openstreetmap.fr/api/interpreter",   // France seulement : en premier pour LotCheck
        "https://overpass-api.de/api/interpreter",
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
        "https://overpass.private.coffee/api/interpreter"      // ex-overpass.kumi.systems
    };
    /** Serveur qui ne couvre qu'une partie du monde : une réponse vide n'y prouve rien. */
    public static boolean regional(String url) { return url.contains("openstreetmap.fr"); }
    /** Saturation passagère : un second essai après quelques secondes réussit souvent. */
    public static boolean retryable(int code) { return code == 429 || code == 502 || code == 503 || code == 504; }
    public static final long RETRY_WAIT_MS = 4000;
    /** Au-delà, on n'essaie plus d'autre serveur (l'utilisateur attend). */
    public static final long BUDGET_MS = 100_000;

    /** Résultat de la lecture d'une réponse HTTP 200. */
    public static final class Answer {
        public final String json, error;
        public final boolean empty;
        Answer(String json, String error, boolean empty) { this.json = json; this.error = error; this.empty = empty; }
    }

    public static Answer read(String body) {
        String b = body == null ? "" : body.replace("﻿", "").trim();
        if (!b.startsWith("{")) return new Answer(null, "réponse illisible (" + snippet(b) + ")", false);
        // Délai ou mémoire dépassés côté serveur : JSON valide, sans données, avec une remarque.
        int r = b.indexOf("\"remark\"");
        if (r >= 0) {
            String rest = b.substring(r);
            if (rest.contains("runtime error") || rest.contains("timed out") || rest.contains("out of memory"))
                return new Answer(null, "serveur saturé (délai dépassé)", false);
        }
        boolean empty = b.replaceAll("\\s+", "").contains("\"elements\":[]");
        return new Answer(b, null, empty);
    }

    /** Début lisible d'une réponse inattendue (page HTML d'erreur, texte…). */
    public static String snippet(String b) {
        String t = b.replaceAll("(?s)<(script|style)[^>]*>.*?</\\1>", " ").replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
        if (t.isEmpty()) return "vide";
        return t.length() > 60 ? t.substring(0, 59).trim() + "…" : t;
    }
}
