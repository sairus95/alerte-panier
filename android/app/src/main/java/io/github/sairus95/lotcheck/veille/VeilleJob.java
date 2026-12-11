package io.github.sairus95.lotcheck.veille;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.util.Log;

/** Passage périodique de la veille, lancé par le système quand le réseau est disponible. */
public class VeilleJob extends JobService {
    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(() -> {
            try {
                VeilleEngine.run(getApplicationContext());
            } catch (Throwable e) {
                Log.w(VeilleEngine.TAG, "veille impossible", e); // nouvel essai au prochain passage
                if (!(e instanceof Exception)) io.github.sairus95.lotcheck.systeme.CrashReport.write(getApplicationContext(), "Erreur évitée (veille)", io.github.sairus95.lotcheck.systeme.CrashReport.stack(e));
            }
            jobFinished(params, false);
        }, "lotcheck-veille").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false; // tâche périodique : le prochain passage suffit
    }
}
