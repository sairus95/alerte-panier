package io.github.sairus95.lotcheck;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import io.github.sairus95.lotcheck.approche.ApprochePlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins propres à LotCheck, inscrits avant le démarrage de Capacitor.
        registerPlugin(ApprochePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
