package io.github.sairus95.lotcheck.approche;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reçoit les entrées et sorties de zones envoyées par le système, même application fermée. */
public class GeofenceReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            ApprocheEngine.onGeofence(context.getApplicationContext(), intent);
        } catch (Throwable t) { // jamais d'arrêt en arrière-plan : la cause est notée pour le rapport
            io.github.sairus95.lotcheck.systeme.CrashReport.write(context.getApplicationContext(), "Erreur évitée (alerte à l'approche)", io.github.sairus95.lotcheck.systeme.CrashReport.stack(t));
        }
    }
}
