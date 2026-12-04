// Патч Android-проекта Capacitor после `npx cap add android`:
//  1) разрешения: камера (кнопка «Снять»), чтение файлов (нормативы из Documents);
//  2) intent-filter для возврата OAuth Яндекса по ссылке avtornadzor://oauth;
//  3) запуск в singleTask, чтобы возврат из браузера попадал в открытое приложение.
// Запуск: node native/patch-android.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const MANIFEST = "android/app/src/main/AndroidManifest.xml";
if (!existsSync(MANIFEST)) {
  console.error("Нет " + MANIFEST + " — сначала выполните npx cap add android");
  process.exit(1);
}
let xml = readFileSync(MANIFEST, "utf8");

const perms = [
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
  '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
];
for (const p of perms) {
  if (!xml.includes(p)) xml = xml.replace("</manifest>", "    " + p + "\n</manifest>");
}

const oauthFilter = `<intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="avtornadzor" android:host="oauth" />
            </intent-filter>`;
if (!xml.includes('android:scheme="avtornadzor"')) {
  xml = xml.replace("</activity>", "    " + oauthFilter + "\n        </activity>");
}

if (!xml.includes('android:launchMode="singleTask"')) {
  xml = xml.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:launchMode="singleTask"');
}

writeFileSync(MANIFEST, xml);
console.log("AndroidManifest.xml patched: permissions + avtornadzor://oauth");

/* ---------- Плагин автообновления APK (скачать + системный установщик) ---------- */
const PKG_DIR = "android/app/src/main/java/ru/avtornadzor/app";
mkdirSync(PKG_DIR, { recursive: true });
const PLUGIN = `package ru.avtornadzor.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {
    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("Некорректная ссылка обновления"); return; }
        new Thread(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "update");
                dir.mkdirs();
                File apk = new File(dir, "AvtorNadzor.apk");
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setRequestProperty("User-Agent", "AvtorNadzor-Updater");
                c.setConnectTimeout(30000);
                c.setReadTimeout(60000);
                int code = c.getResponseCode();
                if (code != 200) { call.reject("HTTP " + code); return; }
                InputStream in = c.getInputStream();
                FileOutputStream out = new FileOutputStream(apk);
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                out.close();
                in.close();
                installApk(apk, call);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Ошибка загрузки обновления" : e.getMessage());
            }
        }).start();
    }

    private void installApk(File apk, PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                call.reject("Разрешите установку из этого источника и повторите обновление");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve(new JSObject());
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Не удалось открыть установщик" : e.getMessage());
        }
    }
}
`;
writeFileSync(join(PKG_DIR, "ApkInstallerPlugin.java"), PLUGIN);

const MAIN = join(PKG_DIR, "MainActivity.java");
let main = readFileSync(MAIN, "utf8");
if (!main.includes("ApkInstallerPlugin")) {
  main = main.replace("import com.getcapacitor.BridgeActivity;", "import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;");
  main = main.replace(
    "public class MainActivity extends BridgeActivity {}",
    `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkInstallerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}`
  );
  writeFileSync(MAIN, main);
}
console.log("ApkInstaller plugin added (автообновление APK)");
