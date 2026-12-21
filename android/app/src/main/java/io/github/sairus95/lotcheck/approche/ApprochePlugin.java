package io.github.sairus95.lotcheck.approche;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

/**
 * Pont entre l'application web (approche.js) et l'alerte native à l'approche d'un magasin.
 * Côté JavaScript : Capacitor.Plugins.LotCheckApproche.
 */
@CapacitorPlugin(
    name = "LotCheckApproche",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }),
        @Permission(alias = "background", strings = { "android.permission.ACCESS_BACKGROUND_LOCATION" })
    }
)
public class ApprochePlugin extends Plugin {

    @Override
    public void load() {
        ApprocheEngine.plugin = this;
        if (getActivity() != null) ApprocheEngine.savePending(getContext(), getActivity().getIntent());
    }

    @Override
    protected void handleOnResume() { ApprocheEngine.foreground = true; }

    @Override
    protected void handleOnPause() { ApprocheEngine.foreground = false; }

    @Override
    protected void handleOnDestroy() {
        ApprocheEngine.foreground = false;
        if (ApprocheEngine.plugin == this) ApprocheEngine.plugin = null;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        ApprocheEngine.savePending(getContext(), intent);
        notifyListeners("open", new JSObject());
    }

    /** Alerte reçue alors que l'application est ouverte : affichée par l'application. */
    void emitApproach(ApprocheRules.Store s, ApprocheRules.Summary m) {
        JSObject o = new JSObject();
        o.put("store", ApprocheEngine.storeJson(s));
        o.put("title", ApprocheRules.title(s));
        o.put("body", ApprocheRules.body(m));
        notifyListeners("approach", o);
    }

    private JSObject status() {
        Context c = getContext();
        android.content.SharedPreferences p = ApprocheEngine.prefs(c);
        JSObject o = new JSObject();
        o.put("available", ApprocheEngine.playServices(c));
        o.put("enabled", p.getBoolean("enabled", false));
        o.put("location", ApprocheEngine.hasFine(c));
        o.put("background", ApprocheEngine.hasBackground(c));
        o.put("backgroundSeparate", Build.VERSION.SDK_INT >= 29);
        o.put("notifications", ApprocheEngine.hasNotifications(c));
        o.put("stores", p.getInt("fenced", 0));
        o.put("storesAt", p.getLong("storesAt", 0));
        o.put("dataAt", p.getLong("dataAt", 0));
        o.put("liveAt", p.getLong("liveAt", 0)); // 1.19.0 : liste vérifiée par le téléphone
        o.put("error", p.getString("error", ""));
        return o;
    }

    @PluginMethod
    public void getStatus(PluginCall call) { call.resolve(status()); }

    @PluginMethod
    public void requestLocation(PluginCall call) {
        if (ApprocheEngine.hasFine(getContext())) { call.resolve(status()); return; }
        requestPermissionForAlias("location", call, "permDone");
    }

    /** « Autoriser tout le temps » : sur Android 11 et plus, le système ouvre la page des autorisations d’Alerte Panier. */
    @PluginMethod
    public void requestBackground(PluginCall call) {
        Context c = getContext();
        if (!ApprocheEngine.hasFine(c)) { call.reject("Autorisez d'abord la position précise."); return; }
        if (ApprocheEngine.hasBackground(c)) { call.resolve(status()); return; }
        requestPermissionForAlias("background", call, "permDone");
    }

    @PermissionCallback
    private void permDone(PluginCall call) {
        ApprocheEngine.apply(getContext());
        call.resolve(status());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /**
     * Réglage et données : { enabled, brands: [[clé, nom, motif]], summary: { clé: { label, n, other, titles } }, dataAt }.
     * Appelé à chaque synchronisation des rappels.
     */
    @PluginMethod
    public void configure(PluginCall call) {
        Context c = getContext();
        android.content.SharedPreferences.Editor e = ApprocheEngine.prefs(c).edit();
        Boolean enabled = call.getBoolean("enabled");
        if (enabled != null) e.putBoolean("enabled", enabled);
        JSArray brands = call.getArray("brands");
        if (brands != null) e.putString("brands", brands.toString());
        JSObject summary = call.getObject("summary");
        Object dataAt = call.getData().opt("dataAt");
        // 1.19.0 : une liste vérifiée par le téléphone plus récente que celle de l'application est gardée.
        long sent = dataAt instanceof Number ? ((Number) dataAt).longValue() : 0;
        if (summary != null && sent >= ApprocheEngine.prefs(c).getLong("liveAt", 0)) {
            e.putString("summary", summary.toString());
            if (sent > 0) e.putLong("dataAt", sent);
        }
        e.apply();
        if (Boolean.FALSE.equals(enabled)) {
            ApprocheEngine.removeAll(c);
            ApprocheEngine.prefs(c).edit().remove("stores").remove("storesAt").remove("centerLat").remove("centerLon")
                .remove("lastStore").remove("lastBrand").remove("sent").remove("pending").apply();
        } else {
            ApprocheEngine.apply(c);
        }
        call.resolve(status());
    }

    /** Nouvelle recherche des magasins autour de la position actuelle (en arrière-plan). */
    @PluginMethod
    public void refreshStores(PluginCall call) {
        ApprocheEngine.scheduleRefresh(getContext(), num(call, "lat"), num(call, "lon"));
        call.resolve(status());
    }

    private static double num(PluginCall call, String k) {
        Object v = call.getData().opt(k);
        return v instanceof Number ? ((Number) v).doubleValue() : Double.NaN;
    }

    /** Essai : affiche la notification pour un magasin { name, key }, sans délai ni quota. */
    @PluginMethod
    public void test(PluginCall call) {
        String key = call.getString("key", "");
        ApprocheRules.Store s = new ApprocheRules.Store("essai/" + key, call.getString("name", "Magasin"), key,
            call.getString("addr", ""), 0, 0);
        String why = ApprocheEngine.approach(getContext(), s, true, -1f, true);
        JSObject o = new JSObject();
        o.put("shown", ApprocheRules.OK.equals(why));
        o.put("reason", why);
        call.resolve(o);
    }

    /** Magasin touché dans une notification (puis oublié). */
    @PluginMethod
    public void takePending(PluginCall call) {
        android.content.SharedPreferences p = ApprocheEngine.prefs(getContext());
        String s = p.getString("pending", null);
        JSObject o = new JSObject();
        if (s != null) {
            p.edit().remove("pending").apply();
            try { o.put("store", new JSONObject(s)); } catch (Exception e) { /* ignoré */ }
        }
        call.resolve(o);
    }
}
