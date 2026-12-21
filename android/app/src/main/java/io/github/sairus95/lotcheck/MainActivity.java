package io.github.sairus95.lotcheck;

import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

import io.github.sairus95.lotcheck.approche.ApprochePlugin;
import io.github.sairus95.lotcheck.systeme.CrashReport;
import io.github.sairus95.lotcheck.systeme.SystemePlugin;
import io.github.sairus95.lotcheck.veille.VeillePlugin;

public class MainActivity extends BridgeActivity {
    private static long lastGone = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        CrashReport.install(getApplication()); // au cas où l'application serait lancée sans LotCheckApp
        // Plugins propres à Alerte Panier, inscrits avant le démarrage de Capacitor.
        registerPlugin(ApprochePlugin.class);
        registerPlugin(SystemePlugin.class);
        registerPlugin(VeillePlugin.class);
        super.onCreate(savedInstanceState);
        if (bridge != null) bridge.addWebViewListener(new WebViewListener() {
            /**
             * Moteur d'affichage arrêté (manque de mémoire ou plantage) : sans ce traitement, Android ferme Alerte Panier.
             * On note la cause, puis on relance l'écran ; si cela se reproduit dans la minute, on laisse Android fermer.
             */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                String why = "?";
                if (Build.VERSION.SDK_INT >= 26 && detail != null) {
                    why = detail.didCrash() ? "plantage du moteur d'affichage"
                        : "moteur d'affichage arrêté par Android (mémoire insuffisante), priorité " + detail.rendererPriorityAtExit();
                }
                CrashReport.write(MainActivity.this, "Moteur d'affichage (WebView) arrêté", why);
                long now = SystemClock.elapsedRealtime();
                boolean again = lastGone != 0 && now - lastGone < 60_000;
                lastGone = now;
                if (again) return false;
                recreate();
                return true;
            }
        });
    }
}
