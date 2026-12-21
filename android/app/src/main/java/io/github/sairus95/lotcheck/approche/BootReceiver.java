package io.github.sairus95.lotcheck.approche;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Le système efface les zones au redémarrage du téléphone et à la mise à jour de l'application : on les remet (et la veille des rappels). */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            Context c = context.getApplicationContext();
            // Chaque relance isolée : une erreur ne doit ni arrêter Alerte Panier ni empêcher l'autre.
            try { ApprocheEngine.apply(c); }
            catch (Throwable t) { io.github.sairus95.lotcheck.systeme.CrashReport.write(c, "Erreur évitée (redémarrage, zones)", io.github.sairus95.lotcheck.systeme.CrashReport.stack(t)); }
            try { io.github.sairus95.lotcheck.veille.VeilleEngine.schedule(c); } // veille des rappels
            catch (Throwable t) { io.github.sairus95.lotcheck.systeme.CrashReport.write(c, "Erreur évitée (redémarrage, veille)", io.github.sairus95.lotcheck.systeme.CrashReport.stack(t)); }
        }
    }
}
