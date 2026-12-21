package io.github.sairus95.lotcheck.systeme;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

import io.github.sairus95.lotcheck.R;

/** Widget « Scanner un ticket » : un toucher ouvre Alerte Panier directement sur l'appareil photo du ticket de caisse. */
public class TicketWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        try {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_ticket);
            v.setOnClickPendingIntent(R.id.wt_root, Raccourcis.pending(c, RaccourcisRules.TICKET, 0x5710));
            for (int id : ids) m.updateAppWidget(id, v);
        } catch (Throwable t) {
            CrashReport.write(c, "Erreur évitée (widget ticket)", CrashReport.stack(t));
        }
    }
}
