package io.github.sairus95.lotcheck.systeme;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Date;

import io.github.sairus95.lotcheck.MainActivity;
import io.github.sairus95.lotcheck.R;

/**
 * Widget d'écran d'accueil : alertes non lues, rappels en cours de mes magasins et de mon foyer, dernier rappel.
 * Les chiffres viennent de l'application (LotCheckSysteme.widget) et de la veille en arrière-plan ; rien n'est
 * téléchargé par le widget lui-même. Le toucher ouvre les alertes.
 */
public class WidgetProvider extends AppWidgetProvider {
    static final String PREFS = "lotcheck_widget";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    /** Données envoyées par l'application à chaque synchronisation. */
    public static void save(Context c, int unread, String title, int mine, int foyer, long at) {
        prefs(c).edit().putInt("unread", unread).putString("title", title == null ? "" : title)
            .putInt("mine", mine).putInt("foyer", foyer).putLong("at", at).apply();
        refresh(c);
    }

    /** Nouvelles alertes annoncées par la veille, application fermée. */
    public static void addUnread(Context c, int n, String title) {
        SharedPreferences p = prefs(c);
        p.edit().putInt("unread", p.getInt("unread", 0) + n).putString("title", title == null ? "" : title)
            .putLong("at", System.currentTimeMillis()).apply();
        refresh(c);
    }

    public static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids != null && ids.length > 0) update(c, m, ids);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        try { update(c, m, ids); }
        catch (Throwable t) { CrashReport.write(c, "Erreur évitée (widget)", CrashReport.stack(t)); }
    }

    static void update(Context c, AppWidgetManager m, int[] ids) {
        SharedPreferences p = prefs(c);
        int unread = p.getInt("unread", 0), mine = p.getInt("mine", -1), foyer = p.getInt("foyer", -1);
        long at = p.getLong("at", 0);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_lotcheck);
        v.setTextViewText(R.id.w_unread, unread == 0 ? "Aucune nouvelle alerte"
            : unread == 1 ? "1 alerte non lue" : unread + " alertes non lues");
        String t = p.getString("title", "");
        v.setTextViewText(R.id.w_title, t.isEmpty() ? "Ouvrez Alerte Panier pour charger les rappels." : t);
        StringBuilder b = new StringBuilder();
        if (mine >= 0) b.append(mine == 0 ? "Aucun rappel en cours dans mes magasins" : mine + " rappel" + (mine > 1 ? "s" : "") + " en cours dans mes magasins");
        if (foyer > 0) { if (b.length() > 0) b.append(" · "); b.append(foyer).append(" pour mon foyer"); }
        v.setTextViewText(R.id.w_mine, b.toString());
        v.setViewVisibility(R.id.w_mine, b.length() == 0 ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.w_at, at == 0 ? "Source : RappelConso" : "Source : RappelConso · " + DateFormat.getTimeFormat(c).format(new Date(at)));
        Intent open = new Intent(c, MainActivity.class)
            .setAction("io.github.sairus95.lotcheck.WIDGET")
            .setData(Uri.parse("lotcheck://alertes"))
            .putExtra("lotcheck_rappel", "*") // la veille ouvre les alertes (VeilleEngine.EXTRA)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0x5700, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        v.setOnClickPendingIntent(R.id.w_ticket, Raccourcis.pending(c, RaccourcisRules.TICKET, 0x5701));
        v.setOnClickPendingIntent(R.id.w_scan, Raccourcis.pending(c, RaccourcisRules.SCANNER, 0x5702));
        for (int id : ids) m.updateAppWidget(id, v);
    }
}
