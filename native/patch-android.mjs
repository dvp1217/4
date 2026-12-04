// Патч Android-проекта Capacitor после `npx cap add android`:
//  1) разрешения: камера (кнопка «Снять»), чтение файлов (нормативы из Documents);
//  2) intent-filter для возврата OAuth Яндекса по ссылке avtornadzor://oauth;
//  3) запуск в singleTask, чтобы возврат из браузера попадал в открытое приложение.
// Запуск: node native/patch-android.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";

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
