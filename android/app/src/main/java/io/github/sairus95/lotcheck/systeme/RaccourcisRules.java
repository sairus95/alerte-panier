package io.github.sairus95.lotcheck.systeme;

/** Liens internes des widgets et raccourcis, sans dépendance Android (testé par RaccourcisRulesTest). */
public final class RaccourcisRules {
    private RaccourcisRules() {}

    public static final String SCHEME = "lotcheck";
    public static final String TICKET = "ticket";
    public static final String SCANNER = "scanner";

    /** « lotcheck://ticket » → "ticket" ; tout autre lien (dont lotcheck://alertes de la veille) → null. */
    public static String action(String uri) {
        if (uri == null) return null;
        String u = uri.trim().toLowerCase(java.util.Locale.ROOT);
        String prefix = SCHEME + "://";
        if (!u.startsWith(prefix)) return null;
        String a = u.substring(prefix.length()).replaceAll("[/?#].*$", "");
        return TICKET.equals(a) || SCANNER.equals(a) ? a : null;
    }
}
