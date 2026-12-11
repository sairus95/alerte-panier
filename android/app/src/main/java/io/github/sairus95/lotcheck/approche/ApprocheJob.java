package io.github.sairus95.lotcheck.approche;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.util.Log;

/** Recherche des magasins autour de la nouvelle position, lancée par le système quand le réseau est disponible. */
public class ApprocheJob extends JobService {
    @Override
    public boolean onStartJob(final JobParameters params) {
        final double lat = params.getExtras().getDouble("lat", Double.NaN);
        final double lon = params.getExtras().getDouble("lon", Double.NaN);
        new Thread(() -> {
            boolean retry = false;
            try {
                ApprocheEngine.refreshNow(getApplicationContext(), lat, lon);
            } catch (Throwable e) {
                Log.w(ApprocheEngine.TAG, "recherche des magasins impossible", e);
                retry = true;
            }
            jobFinished(params, retry);
        }, "lotcheck-approche").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true; // à refaire plus tard
    }
}
