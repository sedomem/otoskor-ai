#!/usr/bin/env python3
"""OtoSkor AI - `npx cap add android` sonrasi Android projesi yamalari.

Tek kaynak: CI (build.yml) bu betigi cagirir; yerelde de ayni sekilde calisir.
Betik IDEMPOTENT'tir (iki kez calistirmak zarar vermez) ve beklenen kalip
bulunamazsa sessizce gecmez: "zorunlu" yamalarda hata verip CIKAR (build'i
yanlis yapilandirilmis halde surdurmemek icin).

Ortam degiskenleri:
  VERSION_CODE          (zorunlu)  ornek: 126  -> 100 + github.run_number
  VERSION_NAME          (zorunlu)  ornek: 1.1.26
  ADMOB_APP_ID          (opsiyonel) varsayilan: gercek OtoSkor Android kimligi
  TARGET_SDK            (opsiyonel) 36 (varsayilan, Play zorunlulugu) | 35 (geri donus: AGP 8.2.2 / Gradle 8.4)
  KOTLIN_STDLIB_VERSION (opsiyonel) varsayilan: SDK 36 -> 1.9.25, SDK 35 -> 1.8.22  (bkz. PLUGINS.md)
Kullanim (repo kokunden):  python3 scripts/patch-android.py
"""
import os
import re
import shutil
import sys
import xml.etree.ElementTree as ET

ROOT = os.getcwd()
AND = os.path.join(ROOT, "android")
ASSETS = os.path.join(ROOT, "mobile", "assets", "android-res")
RES = os.path.join(AND, "app", "src", "main", "res")

TEST_ADMOB_APP_ID = "ca-app-pub-3940256099942544~3347511713"  # Google resmi test kimligi
REAL_ADMOB_APP_ID = "ca-app-pub-1063962879847877~6430540618"  # OtoSkor AI Android (AdMob)
NAVY_HEX = "#101B22"
# SDK -> arac zinciri. 35 = eskiden calisan (kanitli) zincir; 36 = Play zorunlulugu (derlenmedi, bkz. RELEASE_ANDROID.md)
PROFILES = {
    "36": {"agp": "8.11.1", "gradle": "8.13", "kotlin": "1.9.25", "kgp": "1.9.25", "suppress": None},
    "35": {"agp": "8.2.2", "gradle": "8.4", "kotlin": "1.8.22", "kgp": None, "suppress": "35"},
}
errors = []

MAIN_ACTIVITY = """package com.otoskor.analiz;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

// Android 15+ (targetSdk 35+) kenardan kenara cizimi zorunlu kilar; Capacitor 5 WebView'i
// sistem cubuklarinin altina alir. Burada icerik cubuk/kesik (notch)/klavye kadar icerden baslatilir.
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        final View root = findViewById(android.R.id.content);
        root.setBackgroundColor(Color.parseColor("%s"));
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
        c.setAppearanceLightStatusBars(false);      // koyu zemin: acik renk simgeler
        c.setAppearanceLightNavigationBars(false);
    }
}
""" % "#101B22"


def log(msg):
    print("[patch-android] " + msg)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def sub(path, pattern, repl, required=True, flags=0, label=None):
    """regex yer degistir; kalip yoksa ve required ise hata kaydi dusur."""
    label = label or pattern
    text = read(path)
    new, n = re.subn(pattern, repl, text, flags=flags)
    if n == 0:
        (errors if required else []).append("kalip bulunamadi: %s (%s)" % (label, os.path.relpath(path, ROOT)))
        log("ATLANDI/BULUNAMADI: %s" % label)
        return False
    if new != text:
        write(path, new)
    log("ok: %s" % label)
    return True


def main():
    vcode = os.environ.get("VERSION_CODE", "").strip()
    vname = os.environ.get("VERSION_NAME", "").strip()
    admob = os.environ.get("ADMOB_APP_ID", "").strip() or REAL_ADMOB_APP_ID
    tsdk = os.environ.get("TARGET_SDK", "").strip() or "36"
    if tsdk not in PROFILES:
        sys.exit("TARGET_SDK gecersiz: %r (35 veya 36)" % tsdk)
    prof = PROFILES[tsdk]
    kotlin = os.environ.get("KOTLIN_STDLIB_VERSION", "").strip() or prof["kotlin"]

    if not re.fullmatch(r"[1-9][0-9]{0,8}", vcode):
        sys.exit("VERSION_CODE gecersiz/bos: %r" % vcode)
    if not re.fullmatch(r"[0-9]+(\.[0-9]+){1,3}", vname):
        sys.exit("VERSION_NAME gecersiz/bos: %r" % vname)
    if not re.fullmatch(r"ca-app-pub-[0-9]{16}~[0-9]{10}", admob):
        sys.exit("ADMOB_APP_ID bicimi gecersiz (ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY beklenir)")
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", kotlin):
        sys.exit("KOTLIN_STDLIB_VERSION gecersiz: %r" % kotlin)
    if not os.path.isdir(AND):
        sys.exit("android/ klasoru yok - once `npx cap add android` calistirin")

    wrapper = os.path.join(AND, "gradle", "wrapper", "gradle-wrapper.properties")
    variables = os.path.join(AND, "variables.gradle")
    root_gradle = os.path.join(AND, "build.gradle")
    props = os.path.join(AND, "gradle.properties")
    app_gradle = os.path.join(AND, "app", "build.gradle")
    manifest = os.path.join(AND, "app", "src", "main", "AndroidManifest.xml")
    styles = os.path.join(RES, "values", "styles.xml")

    # ---- 1) Gradle / AGP / SDK ----
    sub(wrapper, r"gradle-[0-9.]+-all\.zip", "gradle-%s-all.zip" % prof["gradle"], label="gradle %s" % prof["gradle"])
    sub(variables, r"compileSdkVersion\s*=\s*\d+", "compileSdkVersion = %s" % tsdk, label="compileSdk %s" % tsdk)
    sub(variables, r"targetSdkVersion\s*=\s*\d+", "targetSdkVersion = %s" % tsdk, label="targetSdk %s" % tsdk)
    sub(variables, r"minSdkVersion\s*=\s*\d+", "minSdkVersion = 24", label="minSdk 24")
    sub(root_gradle, r"com\.android\.tools\.build:gradle:[0-9.]+", "com.android.tools.build:gradle:%s" % prof["agp"],
        label="AGP %s" % prof["agp"])
    # AdMob GMA SDK 22.x (admob 5.3.1 varsayilani) 30 Haziran 2026'da kapandi. 23.0.0'a sabitle (23.x: 30 Haziran 2027'ye kadar).
    rg0 = read(root_gradle)
    if "playServicesAdsVersion" not in rg0:
        write(root_gradle, "ext { playServicesAdsVersion = '23.0.0' }\n" + rg0)
    log("ok: GMA SDK 23.0.0")

    p = read(props)
    p = re.sub(r"^android\.suppressUnsupportedCompileSdk=.*\n?", "", p, flags=re.M)  # sdk degisince eskisi kalmasin
    add = []
    if prof["suppress"]:
        add.append("android.suppressUnsupportedCompileSdk=%s" % prof["suppress"])
    if "android.useAndroidX=true" not in p:
        add.append("android.useAndroidX=true")
    # AdMob + RevenueCat ile dexing icin 1.5 GB bellek sinirda; runner'da 7 GB var
    if "org.gradle.jvmargs" in p:
        p = re.sub(r"org\.gradle\.jvmargs=.*", "org.gradle.jvmargs=-Xmx3072m -Dfile.encoding=UTF-8", p)
    else:
        add.append("org.gradle.jvmargs=-Xmx3072m -Dfile.encoding=UTF-8")
    if add:
        p = p.rstrip("\n") + "\n" + "\n".join(add) + "\n"
    write(props, p)
    log("ok: gradle.properties")

    # Kotlin Gradle plugin: SDK 36 zincirinde (Gradle 8.13) eklentilerin 1.8.20 KGP'si yerine koku 1.9.x'e sabitle
    rg = read(root_gradle)
    rg = re.sub(r"[ \t]*classpath ['\"]org\.jetbrains\.kotlin:kotlin-gradle-plugin:[0-9.]+['\"]\n", "", rg)
    if prof["kgp"]:
        rg, n = re.subn(r"(com\.android\.tools\.build:gradle:[0-9.]+['\"]\n)",
                        r"\1        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:%s'\n" % prof["kgp"], rg, count=1)
        if n == 0:
            errors.append("root build.gradle: KGP classpath eklenemedi")
    write(root_gradle, rg)
    vtxt = read(variables)
    vtxt = re.sub(r"[ \t]*kotlin_version\s*=\s*'[^']*'\n", "", vtxt)
    if prof["kgp"]:
        vtxt = re.sub(r"(ext\s*\{\n)", r"\1    kotlin_version = '%s'\n" % prof["kgp"], vtxt, count=1)
    write(variables, vtxt)

    # ---- 2) Kotlin 'duplicate class' onlemi + tum alt modullerin compileSdk'sini sabitle ----
    rg = read(root_gradle)
    rg = re.sub(r"\n// OTOSKOR_(KOTLIN_FORCE|COMPILESDK).*?\n\}\n(?=\n|\Z)", "\n", rg, flags=re.S)
    block = (
        "\n// OTOSKOR_KOTLIN_FORCE: kotlin-stdlib / jdk7 / jdk8 'Duplicate class' hatasini onler\n"
        "allprojects {\n"
        "    configurations.all {\n"
        "        resolutionStrategy {\n"
        "            force 'org.jetbrains.kotlin:kotlin-stdlib:%(v)s',\n"
        "                  'org.jetbrains.kotlin:kotlin-stdlib-jdk7:%(v)s',\n"
        "                  'org.jetbrains.kotlin:kotlin-stdlib-jdk8:%(v)s'\n"
        "        }\n"
        "    }\n"
        "}\n"
        "\n// OTOSKOR_COMPILESDK: Capacitor / eklenti / cordova modullerinin compileSdk'si uygulamayla ayni olsun\n"
        "subprojects {\n"
        "    afterEvaluate { p ->\n"
        "        if (p.hasProperty('android') && p.android.hasProperty('compileSdkVersion')) {\n"
        "            p.android.compileSdkVersion %(sdk)s\n"
        "        }\n"
        "    }\n"
        "}\n" % {"v": kotlin, "sdk": tsdk}
    )
    write(root_gradle, rg.rstrip("\n") + "\n" + block)
    log("ok: kotlin-stdlib %s zorlandi, alt modul compileSdk=%s" % (kotlin, tsdk))

    # ---- 3) app/build.gradle: surum, AdMob placeholder, Firebase bagimliliklari ----
    sub(app_gradle, r"versionCode\s+\d+", "versionCode %s" % vcode, label="versionCode %s" % vcode)
    sub(app_gradle, r'versionName\s+"[^"]*"', 'versionName "%s"' % vname, label="versionName %s" % vname)
    ag = read(app_gradle)
    placeholder = '        manifestPlaceholders = [admobAppId: "%s"]\n' % admob
    if "manifestPlaceholders" in ag:
        ag = re.sub(r"[ \t]*manifestPlaceholders\s*=\s*\[.*?\]\n", placeholder, ag, flags=re.S)
    else:
        ag, n = re.subn(r'(versionName\s+"[^"]*"\n)', lambda m: m.group(1) + placeholder, ag, count=1)
        if n == 0:
            errors.append("defaultConfig icine manifestPlaceholders eklenemedi")
    # Firebase Analytics / Messaging EKLENMEZ: uygulama kullanmiyor (gizlilik + gereksiz bildirim izni)
    write(app_gradle, ag)
    log("ok: app/build.gradle (admobAppId=%s)" % admob)
    # google-services eklentisi: Capacitor 5.7 sablonu classpath'i (4.3.15) ve kosullu `apply plugin` satirini
    # zaten icerir; eksikse (sablon degisirse) eski workflow'daki gibi ekle.
    rg = read(root_gradle)
    if "google-services" not in rg:
        rg, n = re.subn(r"(buildscript\s*\{.*?dependencies\s*\{\n)",
                        r"\1        classpath 'com.google.gms:google-services:4.4.1'\n", rg, count=1, flags=re.S)
        if n == 0:
            errors.append("root build.gradle: google-services classpath eklenemedi")
        write(root_gradle, rg)
    if not re.search(r"apply plugin.*google-services", read(app_gradle)):
        write(app_gradle, read(app_gradle).rstrip("\n") + "\napply plugin: 'com.google.gms.google-services'\n")

    # ---- 4) AndroidManifest ----
    m = read(manifest)
    perms = [
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE",
        "com.google.android.gms.permission.AD_ID",  # reklam kimligi (Play 'Advertising ID' beyani: Evet)
    ]
    for perm in perms:
        if perm not in m:
            m = m.replace("</manifest>", '    <uses-permission android:name="%s" />\n</manifest>' % perm)
    if "android.hardware.camera" not in m:
        # Kamera <input type=file capture> ile acilir; izin YOK. Zorunlu donanim da degil.
        m = m.replace("</manifest>", '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>')
    if "com.google.android.gms.ads.APPLICATION_ID" not in m:
        m, n = re.subn(r"(<application\b[^>]*>)",
                       r'\1\n\n        <!-- AdMob uygulama kimligi: build.gradle manifestPlaceholders.admobAppId (ADMOB_APP_ID) -->\n'
                       r'        <meta-data\n            android:name="com.google.android.gms.ads.APPLICATION_ID"\n'
                       r'            android:value="${admobAppId}" />\n', m, count=1)
        if n == 0:
            errors.append("<application> etiketi bulunamadi")
    # AdMob (play-services-ads-lite) ve Firebase (measurement-api) ayni AD_SERVICES_CONFIG property'sini tanimlar -> manifest merger cakismasi
    if "android.adservices.AD_SERVICES_CONFIG" not in m:
        if "xmlns:tools=" not in m:
            m = re.sub(r"<manifest\b", '<manifest xmlns:tools="http://schemas.android.com/tools"', m, count=1)
        m, n2 = re.subn(r"(<application\b[^>]*>)",
                        r'\1\n        <property android:name="android.adservices.AD_SERVICES_CONFIG"'
                        r' android:resource="@xml/gma_ad_services_config" tools:replace="android:resource" />\n', m, count=1)
        if n2 == 0:
            errors.append("AD_SERVICES_CONFIG property eklenemedi")
    write(manifest, m)
    try:
        ET.parse(manifest)
    except ET.ParseError as e:
        errors.append("AndroidManifest.xml gecersiz XML: %s" % e)
    log("ok: AndroidManifest.xml")
    # GMA 25.x bu XML'i paketlemiyor; manifest'in referans verdigi kaynagi olustur (aksi halde AAPT hatasi)
    adxml_dir = os.path.join(RES, "xml")
    os.makedirs(adxml_dir, exist_ok=True)
    write(os.path.join(adxml_dir, "gma_ad_services_config.xml"),
          '<?xml version="1.0" encoding="utf-8"?>\n<ad-services-config xmlns:android="http://schemas.android.com/apk/res/android" />\n')

    # ---- 5) Ikonlar + splash ----
    if not os.path.isdir(ASSETS):
        errors.append("ikon klasoru yok: mobile/assets/android-res (python3 scripts/gen-icons.py)")
    else:
        for dirpath, _dirs, files in os.walk(ASSETS):
            for fn in files:
                src = os.path.join(dirpath, fn)
                dst = os.path.join(RES, os.path.relpath(src, ASSETS))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copyfile(src, dst)
        # Sablonun gerilen (non-uniform) splash.png dosyalarini sil -> drawable/splash.xml (orantili, ortali logo)
        for d in os.listdir(RES):
            if d.startswith("drawable"):
                f = os.path.join(RES, d, "splash.png")
                if os.path.isfile(f):
                    os.remove(f)
        write(os.path.join(RES, "drawable", "splash.xml"),
              '<?xml version="1.0" encoding="utf-8"?>\n'
              '<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n'
              '    <item android:drawable="@color/ic_launcher_background" />\n'
              '    <item>\n'
              '        <bitmap android:gravity="center" android:src="@drawable/splash_logo" />\n'
              '    </item>\n'
              '</layer-list>\n')
        write(os.path.join(RES, "values", "ic_launcher_background.xml"),
              '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
              '    <color name="ic_launcher_background">%s</color>\n</resources>\n' % NAVY_HEX)
        adaptive = (
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@color/ic_launcher_background"/>\n'
            '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
            '    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n'
            '</adaptive-icon>\n')
        os.makedirs(os.path.join(RES, "mipmap-anydpi-v26"), exist_ok=True)
        write(os.path.join(RES, "mipmap-anydpi-v26", "ic_launcher.xml"), adaptive)
        write(os.path.join(RES, "mipmap-anydpi-v26", "ic_launcher_round.xml"), adaptive)
        # Android 12+ sistem splash'i beyaz yanip sonmesin
        if os.path.isfile(styles):
            s = read(styles)
            if "windowSplashScreenBackground" not in s:
                s, n = re.subn(r'(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)',
                               r'\1\n        <item name="windowSplashScreenBackground">%s</item>' % NAVY_HEX, s, count=1)
                if n == 0:
                    errors.append("styles.xml: AppTheme.NoActionBarLaunch bulunamadi")
                write(styles, s)
        else:
            errors.append("styles.xml yok")
        log("ok: ikon/splash kaynaklari kopyalandi")

    # ---- 6) Kenardan kenara (SDK 35+ zorunlu): icerigi sistem cubuklarina gore doldur ----
    main_java = os.path.join(AND, "app", "src", "main", "java", "com", "otoskor", "analiz", "MainActivity.java")
    if os.path.isfile(main_java):
        write(main_java, MAIN_ACTIVITY)
        log("ok: MainActivity.java (WindowInsets dolgusu; env(safe-area-inset-*) bu durumda 0 olur, cift bosluk yok)")
    else:
        errors.append("MainActivity.java bulunamadi: " + main_java)

    if errors:
        print("\n[patch-android] HATA:", file=sys.stderr)
        for e in errors:
            print("  - " + e, file=sys.stderr)
        sys.exit(1)
    log("TAMAM  sdk=%s agp=%s gradle=%s kotlin=%s versionCode=%s versionName=%s admob=%s" % (tsdk, prof["agp"], prof["gradle"], kotlin, vcode, vname, "TEST" if admob == TEST_ADMOB_APP_ID else "GERCEK"))


if __name__ == "__main__":
    main()
