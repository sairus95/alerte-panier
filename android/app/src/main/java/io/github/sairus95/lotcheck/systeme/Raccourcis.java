package io.github.sairus95.lotcheck.systeme;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import io.github.sairus95.lotcheck.MainActivity;

/**
 * Raccourcis vers un écran d’Alerte Panier (widgets, raccourcis de l'icône) : lotcheck://ticket, lotcheck://scanner.
 * Règles pures (sans Android) dans RaccourcisRules, testées en JUnit.
 */
public final class Raccourcis {
    private Raccourcis() {}

    public static Intent intent(Context c, String action) {
        return new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse(RaccourcisRules.SCHEME + "://" + action))
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    }

    public static PendingIntent pending(Context c, String action, int code) {
        return PendingIntent.getActivity(c, code, intent(c, action), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Action demandée par l'intention qui a ouvert Alerte Panier ("ticket", "scanner"), ou null. */
    public static String actionOf(Intent i) {
        if (i == null || i.getData() == null) return null;
        return RaccourcisRules.action(i.getData().toString());
    }
}
