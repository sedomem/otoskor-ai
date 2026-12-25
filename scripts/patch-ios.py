#!/usr/bin/env python3
"""OtoSkor AI - `npx cap add ios` sonrasi iOS projesi yamalari (Info.plist, gizlilik
manifesti, ikon/splash, surum, opsiyonel manuel imzalama).

IDEMPOTENT ve plistlib/regex tabanli: Linux'ta da calisir (CI disinda test edilebilsin diye).

Ortam degiskenleri:
  IOS_BUILD_NUMBER      (zorunlu)   CFBundleVersion  -> github.run_number
  IOS_MARKETING_VERSION (opsiyonel) varsayilan 1.1 (ios.yml ve appstore_metadata.py ile ayni olmali)
  ADMOB_IOS_APP_ID      (opsiyonel) varsayilan: gercek OtoSkor iOS kimligi
  IOS_ATT_TRACKING      (opsiyonel) 0 (varsayilan) | 1  -> gizlilik manifestosunda NSPrivacyTracking
  IOS_TRACKING_DOMAINS  (IOS_ATT_TRACKING=1 ise) virgullu alan adlari; Apple bos listeyle NSPrivacyTracking=true istemez
  IOS_DEVICE_FAMILY     (opsiyonel) varsayilan "1" (yalniz iPhone; iPad ekran goruntusu gerekmesin)
  --- yalniz imzali (TestFlight) derlemede ---
  IOS_SIGN_MANUAL=1, APPLE_TEAM_ID, IOS_PROFILE_NAME  -> App hedefi Release ayarlari manuel imzaya cekilir
Kullanim (repo kokunden):
  python3 scripts/patch-ios.py eklenti   `npx cap add ios` ONCESI: AdMob eklentisini GMA SDK 11.3.0'a cikarir
  python3 scripts/patch-ios.py           `npx cap add ios` SONRASI: Xcode projesi yamalari
"""
import os
import plistlib
import re
import shutil
import sys

ROOT = os.getcwd()
IOS_APP = os.path.join(ROOT, "ios", "App")
APP_DIR = os.path.join(IOS_APP, "App")
PLIST = os.path.join(APP_DIR, "Info.plist")
PBX = os.path.join(IOS_APP, "App.xcodeproj", "project.pbxproj")
ASSETS = os.path.join(ROOT, "mobile", "assets", "ios")
XCASSETS = os.path.join(APP_DIR, "Assets.xcassets")

TEST_ADMOB_IOS = "ca-app-pub-3940256099942544~1458002511"  # Google resmi test kimligi
REAL_ADMOB_IOS = "ca-app-pub-1063962879847877~5899661417"  # OtoSkor AI iOS (AdMob)
BUNDLE_ID = "com.otoskor.analiz"
# @capacitor-community/admob 5.3.1, GMA iOS SDK 10.12.0'a sabitli. Google 10.x'i 30 Haziran 2026'da kapatti:
# bu surumden gelen isteklere reklam verilmeyebilir (odullu reklam dolmazsa kullanici analiz acamaz).
# 11.3.0: ayni eklentinin 6.0.0 surumunun kullandigi SDK; 5.3.1 kodunda yalniz asagidaki iki satir degisir.
GMA_OLD, GMA_NEW = "10.12.0", "11.3.0"
ADMOB = os.path.join(ROOT, "node_modules", "@capacitor-community", "admob")
errors = []

# Google AdMob SKAdNetwork kimlikleri (developers.google.com/admob/ios/3p-skadnetworks, 2026-12-12 alindi).
# Liste zamanla degisir: yayin oncesi sayfadan yeniden dogrulayin.
SKAD = """cstr6suwn9 4fzdc2evr5 2fnua5tdw4 ydx93a7ass p78axxw29g v72qych5uu ludvb6z3bs cp8zw746q7 3sh42y64q3
c6k4g5qg8m s39g8k73mm wg4vff78zm 3qy4746246 f38h382jlk hs6bdukanm mlmmfzh3r3 v4nxqhlyqp wzmmz9fp6w su67r6k2v3
yclnxrl5pm t38b2kh725 7ug5zh24hu gta9lk7p23 vutu7akeur y5ghdn5j9k v9wttpbfk9 n38lu8286q 47vhws6wlr kbd757ywx3
9t245vhmpl a2p9lx4jpn 22mmun2rn5 44jx6755aq k674qkevps 4468km3ulz 2u9pt9hc89 8s468mfl3y klf5c3l5u5 ppxm28t8ap
kbmxgpxpgc uw77j35x4d 578prtvx9j 4dzt52r2t5 tl55sbb4fm c3frkrj4fj e5fvkxwrpn 8c4e2ghe7u 3rd42ekr43 97r2b46745
3qcr597p9d""".split()

TXT_CAMERA = ("OtoSkor AI, araç fotoğrafı çekip analiz edebilmeniz için kamerayı kullanır. "
              "Çektiğiniz fotoğraflar yalnızca istediğiniz analiz için yapay zekâ servisine gönderilir.")
TXT_PHOTOS = ("Analiz etmek istediğiniz araç fotoğraflarını seçebilmeniz için fotoğraf arşivinize erişir. "
              "Yalnızca sizin seçtiğiniz fotoğraflar kullanılır.")
TXT_ATT = ("Bu izin, size daha alakalı reklamlar gösterebilmemiz için reklam kimliğinizi kullanmamıza olanak tanır. "
           "İzin vermezseniz uygulama aynı şekilde çalışır; yalnızca kişiselleştirilmemiş reklamlar görürsünüz.")


def log(m):
    print("[patch-ios] " + m)


def patch_admob_plugin():
    """node_modules icindeki AdMob eklentisini GMA 11.x ile derlenir hale getirir (idempotent)."""
    podspec = os.path.join(ADMOB, "CapacitorCommunityAdmob.podspec")
    swift = os.path.join(ADMOB, "ios", "Plugin", "Plugin.swift")
    edits = [
        (podspec, "'Google-Mobile-Ads-SDK', '%s'" % GMA_OLD, "'Google-Mobile-Ads-SDK', '%s'" % GMA_NEW),
        (swift, 'requestConfiguration.tag(forChildDirectedTreatment: call.getBool("tagForChildDirectedTreatment")!)',
         'requestConfiguration.tagForChildDirectedTreatment = NSNumber(value: call.getBool("tagForChildDirectedTreatment")!)'),
        (swift, 'requestConfiguration.tagForUnderAge(ofConsent: call.getBool("tagForUnderAgeOfConsent")!)',
         'requestConfiguration.tagForUnderAgeOfConsent = NSNumber(value: call.getBool("tagForUnderAgeOfConsent")!)'),
    ]
    for path, old, new in edits:
        if not os.path.isfile(path):
            sys.exit("AdMob eklentisi dosyasi yok: %s (once npm install)" % os.path.relpath(path, ROOT))
        with open(path, encoding="utf-8") as f:
            txt = f.read()
        if new in txt:
            continue
        if txt.count(old) != 1:
            sys.exit("AdMob eklentisi beklenen surumde degil (5.3.1): %s" % os.path.relpath(path, ROOT))
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(txt.replace(old, new))
    log("ok: AdMob eklentisi GMA iOS SDK %s ile derlenecek" % GMA_NEW)


def patch_plist(admob_id):
    with open(PLIST, "rb") as f:
        pl = plistlib.load(f)
    pl["CFBundleDevelopmentRegion"] = "tr"
    pl["CFBundleLocalizations"] = ["tr", "en"]
    pl["CFBundleDisplayName"] = "OtoSkor AI"
    pl["NSCameraUsageDescription"] = TXT_CAMERA
    pl["NSPhotoLibraryUsageDescription"] = TXT_PHOTOS
    pl["NSUserTrackingUsageDescription"] = TXT_ATT
    pl["GADApplicationIdentifier"] = admob_id
    pl["SKAdNetworkItems"] = [{"SKAdNetworkIdentifier": i + ".skadnetwork"} for i in SKAD]
    pl["ITSAppUsesNonExemptEncryption"] = False  # yalniz standart HTTPS/sistem sifrelemesi -> ihracat uyumu sorusu cikmaz
    pl["UIRequiredDeviceCapabilities"] = ["arm64"]  # sablondaki armv7 eskidir
    pl["UISupportedInterfaceOrientations"] = ["UIInterfaceOrientationPortrait"]
    pl["UISupportedInterfaceOrientations~ipad"] = ["UIInterfaceOrientationPortrait",
                                                   "UIInterfaceOrientationPortraitUpsideDown"]
    pl["UIRequiresFullScreen"] = True
    # Arka plan modu YOK (push/konum/ses yok): UIBackgroundModes eklenmez, varsa kaldirilir.
    pl.pop("UIBackgroundModes", None)
    with open(PLIST, "wb") as f:
        plistlib.dump(pl, f, sort_keys=False)
    log("ok: Info.plist (izin metinleri TR, GADApplicationIdentifier, %d SKAdNetwork, ATT metni)" % len(SKAD))


def privacy_manifest(domains):
    def dt(name, linked, purposes):
        return {"NSPrivacyCollectedDataType": "NSPrivacyCollectedDataType" + name,
                "NSPrivacyCollectedDataTypeLinked": linked,
                "NSPrivacyCollectedDataTypeTracking": False,
                "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurpose" + p for p in purposes]}
    return {
        "NSPrivacyTracking": bool(domains),
        "NSPrivacyTrackingDomains": domains,
        "NSPrivacyCollectedDataTypes": [
            dt("EmailAddress", True, ["AppFunctionality"]),
            dt("UserID", True, ["AppFunctionality"]),
            dt("PhotosorVideos", True, ["AppFunctionality"]),
            dt("Name", True, ["AppFunctionality"]),
            dt("OtherUserContent", True, ["AppFunctionality"]),  # arac bilgisi/ilan metni, "Sonucu bildir" notu
            dt("DeviceID", False, ["ThirdPartyAdvertising"]),
        ],
        "NSPrivacyAccessedAPITypes": [
            {"NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryUserDefaults",
             "NSPrivacyAccessedAPITypeReasons": ["CA92.1"]},
            {"NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryFileTimestamp",
             "NSPrivacyAccessedAPITypeReasons": ["C617.1"]},
        ],
    }


def add_privacy_manifest(domains):
    path = os.path.join(APP_DIR, "PrivacyInfo.xcprivacy")
    with open(path, "wb") as f:
        plistlib.dump(privacy_manifest(domains), f, sort_keys=False)
    txt = open(PBX, encoding="utf-8").read()
    if "PrivacyInfo.xcprivacy" in txt:
        log("ok: PrivacyInfo.xcprivacy zaten projede")
        return
    m_ref = re.search(r"(\w{24}) /\* Assets\.xcassets \*/ = \{isa = PBXFileReference", txt)
    m_grp = re.search(r"^([ \t]*)\w{24} /\* Assets\.xcassets \*/,\n", txt, re.M)
    m_res = re.search(r"^([ \t]*)\w{24} /\* Assets\.xcassets in Resources \*/,\n", txt, re.M)
    m_bf = re.search(r"^[ \t]*\w{24} /\* Assets\.xcassets in Resources \*/ = \{isa = PBXBuildFile;.*\n", txt, re.M)
    m_fr = re.search(r"^[ \t]*\w{24} /\* Assets\.xcassets \*/ = \{isa = PBXFileReference;.*\n", txt, re.M)
    if not (m_ref and m_grp and m_res and m_bf and m_fr):
        errors.append("project.pbxproj: Assets.xcassets kaliplari bulunamadi, PrivacyInfo eklenemedi")
        return
    fr, bf = "0707070700000000000A0A01", "0707070700000000000A0A02"
    for i in (fr, bf):
        if i in txt:
            errors.append("pbxproj ID cakismasi: " + i)
            return
    new_bf = "\t\t%s /* PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile; fileRef = %s /* PrivacyInfo.xcprivacy */; };\n" % (bf, fr)
    new_fr = ("\t\t%s /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference; lastKnownFileType = text.xml; "
              "path = PrivacyInfo.xcprivacy; sourceTree = \"<group>\"; };\n") % fr
    # sondan basa: indeksler kaymasin
    edits = sorted([(m_res.end(), m_res.group(1) + "%s /* PrivacyInfo.xcprivacy in Resources */,\n" % bf),
                    (m_grp.end(), m_grp.group(1) + "%s /* PrivacyInfo.xcprivacy */,\n" % fr),
                    (m_fr.end(), new_fr),
                    (m_bf.end(), new_bf)], key=lambda x: x[0], reverse=True)
    for pos, ins in edits:
        txt = txt[:pos] + ins + txt[pos:]
    with open(PBX, "w", encoding="utf-8", newline="\n") as f:
        f.write(txt)
    log("ok: PrivacyInfo.xcprivacy olusturuldu ve Xcode kaynaklarina eklendi (tracking=%s)" % bool(domains))


def patch_pbx(build, marketing, family, manual, team, profile):
    txt = open(PBX, encoding="utf-8").read()
    pat = re.compile(r"(\t\t\w{24} /\* (Debug|Release) \*/ = \{\n\t\t\tisa = XCBuildConfiguration;\n(?:\t\t\tbaseConfigurationReference = [^\n]*\n)?\t\t\tbuildSettings = \{\n)(.*?)(\t\t\t\};\n\t\t\tname = \2;)", re.S)
    hit = {"n": 0}

    def fix(m):
        body = m.group(3)
        if "PRODUCT_BUNDLE_IDENTIFIER" not in body:
            return m.group(0)  # proje duzeyi ayar blogu; App hedefi degil
        hit["n"] += 1
        body = re.sub(r"CURRENT_PROJECT_VERSION = [^;]*;", "CURRENT_PROJECT_VERSION = %s;" % build, body)
        body = re.sub(r"IPHONEOS_DEPLOYMENT_TARGET = [^;]*;", "IPHONEOS_DEPLOYMENT_TARGET = 15.0;", body)  # Apple: Nisan 2027 itibariyla iOS 15+
        body = re.sub(r"MARKETING_VERSION = [^;]*;", "MARKETING_VERSION = %s;" % marketing, body)
        body = re.sub(r"PRODUCT_BUNDLE_IDENTIFIER = [^;]*;", "PRODUCT_BUNDLE_IDENTIFIER = %s;" % BUNDLE_ID, body)
        if "TARGETED_DEVICE_FAMILY" in body:
            body = re.sub(r'TARGETED_DEVICE_FAMILY = [^;]*;', 'TARGETED_DEVICE_FAMILY = "%s";' % family, body)
        else:
            body += '\t\t\t\tTARGETED_DEVICE_FAMILY = "%s";\n' % family
        if manual and m.group(2) == "Release":
            body = re.sub(r"\t\t\t\tCODE_SIGN_STYLE = [^;]*;\n", "", body)
            body += ('\t\t\t\tCODE_SIGN_STYLE = Manual;\n\t\t\t\tDEVELOPMENT_TEAM = %s;\n'
                     '\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "%s";\n'
                     '\t\t\t\t"CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "Apple Distribution";\n') % (team, profile)
        return m.group(1) + body + m.group(4)

    new = pat.sub(fix, txt)
    if hit["n"] < 2:
        errors.append("project.pbxproj: App hedefi Debug/Release bloklari bulunamadi (bulunan=%d)" % hit["n"])
        return
    with open(PBX, "w", encoding="utf-8", newline="\n") as f:
        f.write(new)
    log("ok: pbxproj CURRENT_PROJECT_VERSION=%s MARKETING_VERSION=%s bundle=%s family=%s%s" %
        (build, marketing, BUNDLE_ID, family, " + manuel imza" if manual else ""))


def copy_assets():
    if not os.path.isdir(ASSETS):
        errors.append("mobile/assets/ios yok (python3 scripts/gen-icons.py)")
        return
    icon_dir = os.path.join(XCASSETS, "AppIcon.appiconset")
    splash_dir = os.path.join(XCASSETS, "Splash.imageset")
    if not (os.path.isdir(icon_dir) and os.path.isdir(splash_dir)):
        errors.append("Assets.xcassets icinde AppIcon/Splash yok (sablon degismis olabilir)")
        return
    shutil.copyfile(os.path.join(ASSETS, "AppIcon-512@2x.png"), os.path.join(icon_dir, "AppIcon-512@2x.png"))
    for n in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        shutil.copyfile(os.path.join(ASSETS, n), os.path.join(splash_dir, n))
    log("ok: 1024 App Store ikonu (alfa yok) + splash kopyalandi")


def main():
    build = os.environ.get("IOS_BUILD_NUMBER", "").strip()
    marketing = os.environ.get("IOS_MARKETING_VERSION", "").strip() or "1.1"
    admob = os.environ.get("ADMOB_IOS_APP_ID", "").strip() or REAL_ADMOB_IOS
    # AdMob'un kendi manifestosu SDK icinde (GMA >= 11.2). Bizim manifesto yalniz alan adi verilirse takip bildirir.
    domains = []
    if os.environ.get("IOS_ATT_TRACKING", "").strip() == "1":
        domains = [d.strip() for d in os.environ.get("IOS_TRACKING_DOMAINS", "").split(",") if d.strip()]
        if not domains:
            print("::warning::IOS_ATT_TRACKING=1 ama IOS_TRACKING_DOMAINS bos: NSPrivacyTracking=false yazildi")
    family = os.environ.get("IOS_DEVICE_FAMILY", "").strip() or "1"
    manual = os.environ.get("IOS_SIGN_MANUAL", "").strip() == "1"
    team = os.environ.get("APPLE_TEAM_ID", "").strip()
    profile = os.environ.get("IOS_PROFILE_NAME", "").strip()

    if not re.fullmatch(r"[1-9][0-9]{0,8}", build):
        sys.exit("IOS_BUILD_NUMBER gecersiz/bos: %r" % build)
    if not re.fullmatch(r"[0-9]+(\.[0-9]+){1,2}", marketing):
        sys.exit("IOS_MARKETING_VERSION gecersiz: %r" % marketing)
    if not re.fullmatch(r"ca-app-pub-[0-9]{16}~[0-9]{10}", admob):
        sys.exit("ADMOB_IOS_APP_ID bicimi gecersiz")
    if family not in ("1", "2", "1,2"):
        sys.exit("IOS_DEVICE_FAMILY gecersiz: %r" % family)
    if manual and not (re.fullmatch(r"[A-Z0-9]{10}", team) and re.fullmatch(r'[^"\\;\n]{1,100}', profile)):
        sys.exit("Manuel imza icin APPLE_TEAM_ID (10 karakter) ve IOS_PROFILE_NAME gerekli")
    if not (os.path.isfile(PLIST) and os.path.isfile(PBX)):
        sys.exit("ios/ projesi yok - once `npx cap add ios` calistirin")

    patch_plist(admob)
    add_privacy_manifest(domains)
    patch_pbx(build, marketing, family, manual, team, profile)
    copy_assets()
    if errors:
        print("\n[patch-ios] HATA:", file=sys.stderr)
        for e in errors:
            print("  - " + e, file=sys.stderr)
        sys.exit(1)
    log("TAMAM  build=%s version=%s admob=%s" % (build, marketing, "TEST" if admob == TEST_ADMOB_IOS else "GERCEK"))


if __name__ == "__main__":
    patch_admob_plugin() if sys.argv[1:] == ["eklenti"] else main()
