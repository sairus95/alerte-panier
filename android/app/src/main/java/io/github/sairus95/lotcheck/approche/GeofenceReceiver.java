package io.github.sairus95.lotcheck.approche;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reçoit les entrées et sorties de zones envoyées par le système, même application fermée. */
public class GeofenceReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        ApprocheEngine.onGeofence(context.getApplicationContext(), intent);
    }
}
