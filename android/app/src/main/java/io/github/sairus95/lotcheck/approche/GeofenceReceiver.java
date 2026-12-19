package io.github.sairus95.lotcheck.approche;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reçoit les entrées et sorties de zones envoyées par le système, même application fermée. */
public class GeofenceReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, final Intent intent) {
        // 1.19.0 : la liste des rappels peut être redemandée au réseau (8 s au plus) : hors du fil principal.
        final Context app = context.getApplicationContext();
        final PendingResult pr = goAsync();
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    ApprocheEngine.onGeofence(app, intent);
                } catch (Throwable t) { // jamais d'arrêt en arrière-plan : la cause est notée pour le rapport
                    io.github.sairus95.lotcheck.systeme.CrashReport.write(app, "Erreur évitée (alerte à l'approche)", io.github.sairus95.lotcheck.systeme.CrashReport.stack(t));
                } finally {
                    pr.finish();
                }
            }
        }, "lotcheck-approche").start();
    }
}
