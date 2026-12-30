// Ajustes nativos aplicados ao projeto Android gerado pelo Capacitor:
// tela sempre ligada, modo imersivo, brilho automático, bateria, microfone e
// ponte de mídia (lê o que está tocando em qualquer player via "acesso às notificações").
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const pkg = cfg.appId;
const javaDir = path.join(root, 'android/app/src/main/java', ...pkg.split('.'));
if (!fs.existsSync(javaDir)) throw new Error('Pasta Java não encontrada: ' + javaDir);

const mediaService = `package ${pkg};

import android.service.notification.NotificationListenerService;

/** Serviço vazio: só existe para o Android liberar a leitura das sessões de mídia (acesso às notificações). */
public class MediaListenerService extends NotificationListenerService {
}
`;
fs.writeFileSync(path.join(javaDir, 'MediaListenerService.java'), mediaService);

const mainActivity = `package ${pkg};

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.Manifest;
import android.content.pm.PackageManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.io.ByteArrayOutputStream;
import java.util.List;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private SensorManager sensorManager;
    private Sensor lightSensor;
    private volatile boolean autoBrightness = true;
    private float smoothed = -1f;
    private long lastApply = 0L;
    private String artKey = "";
    private String artData = "";
    private volatile float lastLux = -1f;

    private final SensorEventListener luxListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent event) {
            lastLux = event.values[0];
            if (!autoBrightness) return;
            float v = event.values[0];
            smoothed = smoothed < 0 ? v : smoothed * 0.8f + v * 0.2f;
            long now = System.currentTimeMillis();
            if (now - lastApply < 1500) return;
            lastApply = now;
            double b = 0.04 + Math.log10(1.0 + smoothed) * 0.3;
            applyBrightness((float) Math.max(0.08, Math.min(1.0, b)));
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    private boolean mediaAccessGranted() {
        String flat = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return flat != null && flat.contains(getPackageName());
    }

    private MediaController pickController() {
        try {
            MediaSessionManager m = (MediaSessionManager) getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> list = m.getActiveSessions(new ComponentName(this, MediaListenerService.class));
            MediaController first = null;
            for (MediaController c : list) {
                if (first == null) first = c;
                PlaybackState s = c.getPlaybackState();
                if (s != null && s.getState() == PlaybackState.STATE_PLAYING) return c;
            }
            return first;
        } catch (Exception e) {
            return null;
        }
    }

    private String encodeArt(MediaMetadata md) {
        try {
            Bitmap b = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
            if (b == null) b = md.getBitmap(MediaMetadata.METADATA_KEY_ART);
            if (b == null) b = md.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
            if (b == null) return "";
            int max = 240;
            float k = Math.min(1f, (float) max / Math.max(b.getWidth(), b.getHeight()));
            Bitmap s = k < 1f ? Bitmap.createScaledBitmap(b, Math.round(b.getWidth() * k), Math.round(b.getHeight() * k), true) : b;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            s.compress(Bitmap.CompressFormat.JPEG, 72, out);
            return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private SpeechRecognizer recognizer;
    private static final int REQ_MIC = 7731;

    /** Chama window.__speech(tipo, texto) na página: ready, partial, result, error, end. */
    private void speech(final String type, final String text) {
        final String js = "window.__speech&&window.__speech(" + JSONObject.quote(type) + "," + JSONObject.quote(text == null ? "" : text) + ")";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                getBridge().getWebView().evaluateJavascript(js, null);
            }
        });
    }

    private String firstOf(Bundle b) {
        ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return (l == null || l.isEmpty()) ? "" : l.get(0);
    }

    private void beginListening() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            speech("error", "none");
            return;
        }
        if (recognizer != null) recognizer.destroy();
        recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle p) { speech("ready", ""); }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float v) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onEvent(int t, Bundle b) { }
            @Override public void onPartialResults(Bundle b) {
                String t = firstOf(b);
                if (t.length() > 0) speech("partial", t);
            }
            @Override public void onResults(Bundle b) {
                String t = firstOf(b);
                if (t.length() > 0) speech("result", t); else speech("error", "nomatch");
            }
            @Override public void onError(int code) {
                String k = code == SpeechRecognizer.ERROR_NO_MATCH ? "nomatch"
                    : code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "timeout"
                    : code == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ? "busy"
                    : code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "perm"
                    : (code == SpeechRecognizer.ERROR_NETWORK || code == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) ? "network"
                    : "erro " + code;
                speech("error", k);
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        recognizer.startListening(i);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_MIC) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) beginListening();
            else speech("error", "perm");
        }
    }

    @Override
    public void onDestroy() {
        if (recognizer != null) recognizer.destroy();
        super.onDestroy();
    }

    /** Ponte exposta à página como window.DeskNative. */
    private class NativeBridge {
        /** Nível de bateria e se está carregando, no formato "87,1" (vazio se indisponível). */
        @JavascriptInterface
        public String getBattery() {
            Intent i = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (i == null) return "";
            int level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
            int status = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
            if (level < 0 || scale <= 0) return "";
            return Math.round(level * 100f / scale) + "," + (charging ? 1 : 0);
        }

        @JavascriptInterface
        public void setAutoBrightness(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    autoBrightness = on;
                    if (!on) applyBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE);
                }
            });
        }

        /** Abre a tela do Android onde se liga o "acesso às notificações" para este app. */
        @JavascriptInterface
        public void openMediaAccessSettings() {
            try {
                Intent i = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception e) {
                // sem tela de configuração disponível
            }
        }

        /** Abre um endereço no navegador do aparelho. */
        @JavascriptInterface
        public void openUrl(String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception e) {
                // sem navegador disponível
            }
        }

        /** Pede a permissão de notificações (Android 13+). */
        @JavascriptInterface
        public void askNotif() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 7);
                        }
                    } catch (Exception e) {
                        // ignora
                    }
                }
            });
        }

        /** Mostra uma notificação do sistema (lembretes e contagens). */
        @JavascriptInterface
        public void notify(final String title, final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 7);
                            return;
                        }
                        android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                        android.app.Notification.Builder b;
                        if (Build.VERSION.SDK_INT >= 26) {
                            nm.createNotificationChannel(new android.app.NotificationChannel("deskdash", "Lembretes", android.app.NotificationManager.IMPORTANCE_HIGH));
                            b = new android.app.Notification.Builder(MainActivity.this, "deskdash");
                        } else {
                            b = new android.app.Notification.Builder(MainActivity.this);
                        }
                        b.setContentTitle(title).setContentText(text).setSmallIcon(getApplicationInfo().icon).setAutoCancel(true);
                        nm.notify((int) (System.currentTimeMillis() % 100000), b.build());
                    } catch (Exception e) {
                        // ignora
                    }
                }
            });
        }

        /** JSON com o que está tocando: access, active, pkg, title, artist, album, duration, position, playing, art. */
        @JavascriptInterface
        public String getMedia() {
            JSONObject o = new JSONObject();
            try {
                boolean ok = mediaAccessGranted();
                o.put("access", ok);
                if (!ok) return o.toString();
                MediaController c = pickController();
                if (c == null) {
                    o.put("active", false);
                    return o.toString();
                }
                o.put("active", true);
                o.put("pkg", c.getPackageName());
                MediaMetadata md = c.getMetadata();
                if (md != null) {
                    String title = nz(md.getString(MediaMetadata.METADATA_KEY_TITLE));
                    String artist = nz(md.getString(MediaMetadata.METADATA_KEY_ARTIST));
                    if (artist.length() == 0) artist = nz(md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST));
                    o.put("title", title);
                    o.put("artist", artist);
                    o.put("album", nz(md.getString(MediaMetadata.METADATA_KEY_ALBUM)));
                    o.put("duration", md.getLong(MediaMetadata.METADATA_KEY_DURATION));
                    String key = title + "|" + artist;
                    if (!key.equals(artKey)) {
                        artKey = key;
                        artData = encodeArt(md);
                    }
                    o.put("art", artData);
                }
                PlaybackState ps = c.getPlaybackState();
                if (ps != null) {
                    o.put("playing", ps.getState() == PlaybackState.STATE_PLAYING);
                    o.put("position", ps.getPosition());
                }
            } catch (Exception e) {
                // devolve o que foi montado até aqui
            }
            return o.toString();
        }

        /** Começa a ouvir (pede a permissão do microfone na primeira vez). Resultados chegam em window.__speech. */
        @JavascriptInterface
        public void startListening() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQ_MIC);
                    } else {
                        beginListening();
                    }
                }
            });
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (recognizer != null) recognizer.stopListening();
                }
            });
        }

        /** Comandos: play, pause, toggle, next, prev. */
        @JavascriptInterface
        public void mediaCommand(String cmd) {
            try {
                MediaController c = pickController();
                if (c == null) return;
                MediaController.TransportControls t = c.getTransportControls();
                if ("play".equals(cmd)) t.play();
                else if ("pause".equals(cmd)) t.pause();
                else if ("next".equals(cmd)) t.skipToNext();
                else if ("prev".equals(cmd)) t.skipToPrevious();
                else if ("toggle".equals(cmd)) {
                    PlaybackState s = c.getPlaybackState();
                    if (s != null && s.getState() == PlaybackState.STATE_PLAYING) t.pause();
                    else t.play();
                }
            } catch (Exception e) {
                // ignora
            }
        }

        /** Volume de mídia do aparelho, de 0 a 100 (-1 se indisponível). */
        /** Mostra (true) ou esconde (false) o papel de parede do aparelho atrás do app. */
        @JavascriptInterface
        public void setWallpaper(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        int c = on ? android.graphics.Color.TRANSPARENT : android.graphics.Color.BLACK;
                        if (on) {
                            getWindow().setFormat(android.graphics.PixelFormat.TRANSLUCENT);
                            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WALLPAPER);
                        } else {
                            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WALLPAPER);
                        }
                        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(c));
                        getBridge().getWebView().setBackgroundColor(c);
                    } catch (Exception e) {
                        // se o aparelho não deixar, o app continua com o fundo normal
                    }
                }
            });
        }

        /** Luz do ambiente em lux (-1 se o aparelho ainda não informou). */
        @JavascriptInterface
        public float getLux() { return lastLux; }
        @JavascriptInterface
        public int getVolume() {
            try {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
                int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
                if (max <= 0) return -1;
                return Math.round(am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC) * 100f / max);
            } catch (Exception e) {
                return -1;
            }
        }

        /** Ajusta o volume de mídia do aparelho (0 a 100). */
        @JavascriptInterface
        public void setVolume(int pct) {
            try {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
                int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
                int v = Math.max(0, Math.min(max, Math.round(pct * max / 100f)));
                am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, v, 0);
            } catch (Exception e) {
                // ignora (por exemplo, modo Não Perturbe sem permissão)
            }
        }
    }

    private void applyBrightness(float b) {
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = b;
        getWindow().setAttributes(lp);
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        hideSystemBars();
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        lightSensor = sensorManager != null ? sensorManager.getDefaultSensor(Sensor.TYPE_LIGHT) : null;
        getBridge().getWebView().addJavascriptInterface(new NativeBridge(), "DeskNative");
    }

    @Override
    public void onResume() {
        super.onResume();
        hideSystemBars();
        if (sensorManager != null && lightSensor != null) {
            sensorManager.registerListener(luxListener, lightSensor, SensorManager.SENSOR_DELAY_NORMAL);
        }
    }

    @Override
    public void onPause() {
        if (sensorManager != null) sensorManager.unregisterListener(luxListener);
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }
}
`;
fs.writeFileSync(path.join(javaDir, 'MainActivity.java'), mainActivity);

const styles = `<?xml version="1.0" encoding="utf-8"?>
<resources>

    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:windowBackground">@android:color/black</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">#000000</item>
        <item name="android:background">@android:color/black</item>
    </style>
</resources>
`;
fs.writeFileSync(path.join(root, 'android/app/src/main/res/values/styles.xml'), styles);

/* manifesto: permissões (microfone, localização opcional) e o serviço de leitura de mídia */
const manifestPath = path.join(root, 'android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
for (const perm of ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'POST_NOTIFICATIONS']) {
  if (!manifest.includes('android.permission.' + perm)) {
    manifest = manifest.replace('<application', `<uses-permission android:name="android.permission.${perm}" />\n    <application`);
  }
}
if (!manifest.includes('android.speech.RecognitionService')) {
  manifest = manifest.replace('<application', '<queries>\n        <intent><action android:name="android.speech.RecognitionService" /></intent>\n    </queries>\n    <application');
}
if (!manifest.includes('MediaListenerService')) {
  const service = `    <service android:name=".MediaListenerService" android:label="Desk Dash" android:exported="true"
        android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
        <intent-filter>
            <action android:name="android.service.notification.NotificationListenerService" />
        </intent-filter>
    </service>
`;
  manifest = manifest.replace('</application>', service + '    </application>');
}
fs.writeFileSync(manifestPath, manifest);
console.log('Android patch aplicado em', javaDir);
