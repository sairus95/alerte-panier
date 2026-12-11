package io.github.sairus95.lotcheck;

import android.app.Application;

import io.github.sairus95.lotcheck.systeme.CrashReport;

/** Application : enregistre la cause d'un arrêt (rapport proposé au lancement suivant). */
public class LotCheckApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        CrashReport.install(this);
    }
}
