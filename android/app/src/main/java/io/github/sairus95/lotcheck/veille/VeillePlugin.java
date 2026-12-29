package io.github.sairus95.lotcheck.veille;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Map;

/**
 * Pont entre l'application web (app.js) et la veille des rappels application fermée.
 * Côté JavaScript : Capacitor.Plugins.LotCheckVeille.
 */
@CapacitorPlugin(name = "LotCheckVeille")
public class VeillePlugin extends Plugin {

    @Override
    public void load() {
        VeilleEngine.plugin = this;
        VeilleEngine.foreground = true;
        if (getActivity() != null) VeilleEngine.savePending(getContext(), getActivity().getIntent());
    }

    @Override
    protected void handleOnResume() { VeilleEngine.foreground = true; }

    @Override
    protected void handleOnPause() { VeilleEngine.foreground = false; }

    @Override
    protected void handleOnDestroy() {
        VeilleEngine.foreground = false;
        if (VeilleEngine.plugin == this) VeilleEngine.plugin = null;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent != null && intent.getStringExtra(VeilleEngine.EXTRA) != null) {
            VeilleEngine.savePending(getContext(), intent);
            notifyListeners("open", new JSObject());
        }
    }

    private JSObject status() {
        Context c = getContext();
        SharedPreferences p = VeilleEngine.prefs(c);
        JSObject o = new JSObject();
        o.put("enabled", p.getBoolean("enabled", false));
        o.put("notifications", VeilleEngine.hasNotifications(c));
        o.put("lastRun", p.getLong("lastRun", 0));
        o.put("lastHits", p.getInt("lastHits", 0));
        o.put("error", p.getString("error", ""));
        o.put("sharedAt", p.getLong("sharedAt", 0));
        return o;
    }

    @PluginMethod
    public void getStatus(PluginCall call) { call.resolve(status()); }

    /**
     * Réglage et données, à chaque synchronisation et à chaque changement de réglage :
     * { enabled, products: [codes], keys: [enseignes], labels: { clé: nom }, cats: [catégories],
     *   brands: [[clé, nom, motif]], since: date de la dernière fiche vue par l'application, seen: [identifiants],
     *   scans: [codes scannés récemment], names: [{ n, t, w, b, c }], stop, weak: [mots], shops: [enseignes],
     *   tickets: [[code probable, produit]] (1.19.0), shared: [alertes Europe / hors UE déjà vues par l'application] }.
     */
    @PluginMethod
    public void configure(PluginCall call) {
        Context c = getContext();
        SharedPreferences.Editor e = VeilleEngine.prefs(c).edit();
        Boolean enabled = call.getBoolean("enabled");
        if (enabled != null) e.putBoolean("enabled", enabled);
        put(e, "products", call.getArray("products"));
        put(e, "keys", call.getArray("keys"));
        put(e, "cats", call.getArray("cats"));
        put(e, "brands", call.getArray("brands"));
        put(e, "appSeen", call.getArray("seen"));
        put(e, "foyer", call.getArray("foyer"));
        put(e, "scans", call.getArray("scans"));
        put(e, "names", call.getArray("names"));
        put(e, "stop", call.getArray("stop"));
        put(e, "weak", call.getArray("weak"));
        put(e, "shops", call.getArray("shops"));
        put(e, "tickets", call.getArray("tickets"));
        put(e, "appShared", call.getArray("shared"));
        JSObject labels = call.getObject("labels");
        if (labels != null) e.putString("labels", labels.toString());
        JSObject owners = call.getObject("owners"); // 1.22.0 : produits d'un proche { code ou nom: prénom }
        e.putString("owners", owners == null ? "{}" : owners.toString());
        String since = call.getString("since");
        if (since != null) e.putString("since", since);
        e.apply();
        VeilleEngine.schedule(c);
        call.resolve(status());
    }

    private static void put(SharedPreferences.Editor e, String k, JSArray a) {
        if (a != null) e.putString(k, a.toString());
    }

    /** Rappels déjà annoncés par la veille : l'application ne les notifie pas une seconde fois. */
    @PluginMethod
    public void notified(PluginCall call) {
        Map<String, Long> m = VeilleEngine.stamps(VeilleEngine.prefs(getContext()), "notified");
        JSObject o = new JSObject();
        o.put("ids", new JSONArray(m.keySet()));
        call.resolve(o);
    }

    /** Fiche touchée dans une notification (puis oubliée) : { id } ou { list: true }. */
    @PluginMethod
    public void takePending(PluginCall call) {
        SharedPreferences p = VeilleEngine.prefs(getContext());
        String s = p.getString("pending", null);
        JSObject o = new JSObject();
        if (s != null) {
            p.edit().remove("pending").apply();
            if ("*".equals(s)) o.put("list", true); else o.put("id", s);
        }
        call.resolve(o);
    }
}
