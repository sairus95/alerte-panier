package io.github.sairus95.lotcheck.systeme;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;

/**
 * Fonctions du téléphone pour l'application web (Capacitor.Plugins.LotCheckSysteme) :
 * position, recherche OpenStreetMap, ouverture d'un lien dans le navigateur.
 */
@CapacitorPlugin(
    name = "LotCheckSysteme",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION })
    }
)
public class SystemePlugin extends Plugin {

    private boolean hasLocation() {
        Context c = getContext();
        return ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    /** Position actuelle : { lat, lon, accuracy }. Erreurs : code DENIED, OFF, UNAVAILABLE. */
    @PluginMethod
    public void getPosition(PluginCall call) {
        if (!hasLocation()) { requestPermissionForAlias("location", call, "positionPermission"); return; }
        locate(call);
    }

    @PermissionCallback
    private void positionPermission(PluginCall call) {
        if (hasLocation()) locate(call);
        else call.reject("Localisation refusée", "DENIED");
    }

    @SuppressLint("MissingPermission")
    private void locate(PluginCall call) {
        Context c = getContext();
        LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        if (lm != null && Build.VERSION.SDK_INT >= 28 && !lm.isLocationEnabled()) {
            call.reject("La localisation du téléphone est désactivée", "OFF");
            return;
        }
        boolean gms;
        try { gms = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(c) == ConnectionResult.SUCCESS; }
        catch (Throwable t) { gms = false; }
        if (!gms) { fromLocationManager(call, lm); return; }
        LocationServices.getFusedLocationProviderClient(c)
            // « high » : reconnaissance du magasin où l'on est (application ouverte), position précise.
            .getCurrentLocation(Boolean.TRUE.equals(call.getBoolean("high", false)) ? Priority.PRIORITY_HIGH_ACCURACY : Priority.PRIORITY_BALANCED_POWER_ACCURACY, null)
            .addOnSuccessListener(l -> {
                if (l != null) { resolve(call, l); return; }
                LocationServices.getFusedLocationProviderClient(c).getLastLocation()
                    .addOnSuccessListener(last -> { if (last != null) resolve(call, last); else fromLocationManager(call, lm); })
                    .addOnFailureListener(e -> fromLocationManager(call, lm));
            })
            .addOnFailureListener(e -> fromLocationManager(call, lm));
    }

    /** Sans services Google : dernière position connue du système. */
    @SuppressLint("MissingPermission")
    private void fromLocationManager(PluginCall call, LocationManager lm) {
        Location best = null;
        if (lm != null) {
            for (String p : lm.getProviders(true)) {
                try {
                    Location l = lm.getLastKnownLocation(p);
                    if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                } catch (SecurityException e) { /* fournisseur interdit */ }
            }
        }
        if (best != null) resolve(call, best);
        else call.reject("Position introuvable pour le moment", "UNAVAILABLE");
    }

    private void resolve(PluginCall call, Location l) {
        JSObject o = new JSObject();
        o.put("lat", l.getLatitude());
        o.put("lon", l.getLongitude());
        o.put("accuracy", l.hasAccuracy() ? l.getAccuracy() : -1);
        o.put("time", l.getTime());
        call.resolve(o);
    }

    /** Requête Overpass envoyée par le téléphone : { json } (texte brut de la réponse). */
    @PluginMethod
    public void overpass(PluginCall call) {
        final String q = call.getString("query", "");
        if (q.isEmpty()) { call.reject("Requête vide"); return; }
        new Thread(() -> {
            try {
                JSObject o = new JSObject();
                o.put("json", Overpass.query(getContext(), q));
                call.resolve(o);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()), "NETWORK");
            }
        }, "lotcheck-overpass").start();
    }

    /**
     * Mise à jour en un geste : { url } d'un APK des releases du dépôt. Progression : événement « updateProgress »
     * { loaded, total }. Erreurs : PERMISSION (réglage « Installer des applications inconnues » ouvert), URL, FILE, SAME.
     */
    @PluginMethod
    public void installApk(PluginCall call) {
        final String url = call.getString("url", "");
        if (!Updater.allowed(url)) { call.reject("Lien de mise à jour refusé", "URL"); return; }
        final Context c = getContext();
        if (!Updater.canInstall(c)) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { c.startActivity(i); } catch (Exception e) { /* réglage introuvable */ }
            call.reject("Autorisez LotCheck à installer des applications, puis revenez et touchez de nouveau « Mettre à jour ».", "PERMISSION");
            return;
        }
        new Thread(() -> {
            try {
                String v = Updater.run(c, url, (loaded, total) -> {
                    JSObject p = new JSObject();
                    p.put("loaded", loaded);
                    p.put("total", total);
                    notifyListeners("updateProgress", p);
                });
                JSObject o = new JSObject();
                o.put("version", v);
                call.resolve(o);
            } catch (Updater.Refused e) {
                call.reject(e.getMessage(), e.code);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()), "DOWNLOAD");
            }
        }, "lotcheck-maj").start();
    }

    /** Ouvre un lien https dans le navigateur du téléphone (téléchargement de la mise à jour, fiche officielle…). */
    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://")) { call.reject("Lien refusé"); return; }
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); call.resolve(); }
        catch (Exception e) { call.reject("Aucun navigateur pour ouvrir ce lien"); }
    }

    /** Rapport du dernier arrêt de LotCheck : { text } (vide s'il n'y en a pas), et l'en-tête de l'appareil. */
    @PluginMethod
    public void lastCrash(PluginCall call) {
        JSObject o = new JSObject();
        o.put("text", CrashReport.read(getContext()));
        o.put("device", CrashReport.header(getContext()));
        call.resolve(o);
    }

    @PluginMethod
    public void clearCrash(PluginCall call) {
        CrashReport.clear(getContext());
        call.resolve();
    }

    /** Partage d'un rappel à un proche : feuille de partage d'Android (SMS, messageries, e-mail…). */
    @PluginMethod
    public void share(PluginCall call) {
        String text = call.getString("text", "");
        if (text.isEmpty()) { call.reject("Rien à partager"); return; }
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, call.getString("title", "Rappel de produit"))
            .putExtra(Intent.EXTRA_TEXT, text);
        Intent chooser = Intent.createChooser(send, "Partager le rappel");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(chooser); call.resolve(); }
        catch (Exception e) { call.reject("Partage impossible", e); }
    }

    /** Données du widget d'écran d'accueil : { unread, title, mine, foyer, at }. */
    @PluginMethod
    public void widget(PluginCall call) {
        Object at = call.getData().opt("at");
        WidgetProvider.save(getContext(), call.getInt("unread", 0), call.getString("title", ""), call.getInt("mine", -1),
            call.getInt("foyer", -1), at instanceof Number ? ((Number) at).longValue() : System.currentTimeMillis());
        call.resolve();
    }
}
