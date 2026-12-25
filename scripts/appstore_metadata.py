#!/usr/bin/env python3
"""OtoSkor AI - App Store Connect: surum, magaza metni (tr + en), ekran goruntuleri, inceleme notu, gonderim.

Kullanim (repo kokunden):
  python3 scripts/appstore_metadata.py kontrol   cevrimdisi: metin sinirlari + gorseller (anahtar gerekmez)
  python3 scripts/appstore_metadata.py durum     yalniz OKUR: surumler, derlemeler, gonderimler
  python3 scripts/appstore_metadata.py [metin]   1.1 surumunu olusturur/gunceller (canli surume DOKUNMAZ, gondermez)
  python3 scripts/appstore_metadata.py submit    en yeni 1.1 derlemesini baglar, kademeli yayini acar, incelemeye gonderir

Gerekli ortam degiskenleri (kontrol haric): ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64
Istege bagli:
  ASC_LOCALES       varsayilan "tr,en-US,en-GB" (Turkiye magazasinin varsayilan dili en-GB'dir)
  ASC_BUILD         yalniz bu derleme numarasi gonderilsin (bos = en yeni)
  ASC_WAIT_MIN      derleme isleniyorsa en cok kac dakika beklensin (varsayilan 30)
  ASC_RELEASE_TYPE  AFTER_APPROVAL (varsayilan) | MANUAL
  ASC_CONTACT_FIRST/LAST/PHONE/EMAIL  yalniz canli surumde iletisim bilgisi yoksa (secret olarak verin)

Depo ve Actions gunlukleri herkese acik: iletisim bilgisi ve anahtar gunluge YAZILMAZ.
"""
import base64
import glob
import hashlib
import os
import sys
import time

VERSION = "1.1"
BUNDLE = "com.otoskor.analiz"
API = os.environ.get("ASC_API_BASE", "https://api.appstoreconnect.apple.com")
SITE = "https://sedomem.github.io/otoskor-ai/"
DEV_SITE = "https://otoskor.sedomem.workers.dev"  # app-ads.txt burada (Cloudflare worker)
PRIVACY = SITE + "privacy.html"
NOTES_FILE = "mobile/store-ios/inceleme-notu.txt"
SHOT_TYPE = "APP_IPHONE_67"  # 1290x2796 bu kumeye yuklenir
SHOT_SIZES = {(1290, 2796), (1320, 2868), (1260, 2736)}
SHOTS = {"tr": "mobile/store-ios/shots", "en": "mobile/store-ios/shots-en"}  # en klasoru yoksa atlanir

TR = {
    "name": "OtoSkor AI: İkinci El Araç",
    "subtitle": "Fiyat, puan, ekspertiz listesi",
    "keywords": "araba,otomobil,oto,analiz,piyasa,hasar,boya,kaporta,pazarlık,kilometre,alınır,kıyas,kronik,ilan",
    "promo": "Baktığın aracı fotoğrafla, listeden seçerek ya da ilan metniyle ekle. "
             "Puanını, veri güvenini ve kilometresine göre piyasa ortalamasını gör.",
    "description": """İkinci el araç alırken "Bu araç alınır mı, fiyatı uygun mu?" sorusuna hızlı bir ön değerlendirme.

ARACI ÜÇ YOLLA EKLE
• Fotoğraf: aracın başındayken çek, önerilen marka ve modeli kontrol et
• Seçim: marka, seri, model, yıl, kilometre, vites, yakıt, kasa, motor hacmi ve gücü
• İlan: linkini, metnini ya da ekran görüntüsünü ekle, bilgiler forma dolsun

SONUÇTA NE VAR?
• 10 üzerinden puan ve puanın hangi başlıklardan oluştuğu
• Veri güveni: sonucun ne kadar bilgiye dayandığını gösterir
• Kilometreye göre ortalama piyasa fiyatı ve fiyat aralığı
• Kaporta şeması: boyalı ve değişen parçaları dokunarak işaretle
• Pazarlık: ilk teklif önerisi ve satıcıya sorulacak sorular
• Ekspertiz listesi: araca özel kontrol edilecek noktalar
• Garaj: baktığın araçları cihazında sakla
• Kıyas: iki aracı yan yana gör

ANALİZ HAKKI
Misafir olarak 1 analiz yapabilirsin. E-posta ile kayıt olursan toplam 2 analiz hakkın olur. Sonraki her analiz için kısa bir ödüllü video izlersin. Uygulama içi satın alma yoktur. Uygulamada reklam gösterilir.

FİYAT HAKKINDA
Piyasa ortalaması alınmıştır, %100 doğru değildir. Mutlaka araştırın. Puan için istenen fiyat ve kilometre gerekir. Yeterli veri yoksa puan veya fiyat gösterilmez.

ÖNEMLİ
Sonuçlar tahmindir; ekspertiz, resmî değerleme veya yetkili servis kontrolünün yerine geçmez. Satın almadan önce aracı yetkili bir ekspertize gösterin.

GİZLİLİK
Araç bilgilerin ve fotoğrafların, yalnızca onayınla yapay zekâ hizmetlerine gönderilir. Hesabını uygulama içinden silebilirsin: Ayarlar, Profil, Hesabı Sil.""",
    "whatsnew": """OtoSkor AI 1.1

• Araç ekleme yenilendi: fotoğraf çek, listeden seç ya da ilanın linkini, metnini, ekran görüntüsünü ekle
• Yalnız marka ve seriyle de sonuç: ne kadar bilgi girersen o kadar ayrıntı
• Puan artık hesap motoruyla, 10 üzerinden ve başlık başlık veriliyor
• Veri güveni göstergesi: sonucun ne kadar bilgiye dayandığını gör
• Kilometreye göre ortalama piyasa fiyatı
• Kaporta şeması: boyalı ve değişen parçaları işaretle
• Yenilenen pazarlık, ekspertiz listesi, garaj ve kıyas ekranları
• Misafire 1, kayıt olana toplam 2 analiz; sonrası ödüllü video ile""",
}
EN = {
    "name": "OtoSkor AI: Used Car Check",
    "subtitle": "Score, price & inspection list",
    "keywords": "auto,vehicle,value,analysis,damage,paint,mileage,compare,negotiate,photo,buy,market,turkey,listing",
    "promo": "Add a car by photo, by picking it from a list or by pasting the listing text. "
             "See its score, data confidence and the market average for its mileage.",
    "description": """A quick pre-check for used cars in Türkiye: is this car worth a closer look, and is the price reasonable?

ADD A CAR IN THREE WAYS
• Photo: take a picture next to the car and confirm the suggested make and model
• Pick: make, series, model, year, mileage, gearbox, fuel, body type, engine size and power
• Listing: add its link, text or a screenshot and the form is filled in

WHAT YOU GET
• A score out of 10 and the parts it is made of
• Data confidence: how much information the result is based on
• Average market price and price range for the car's mileage
• Body diagram: tap the repainted and replaced panels
• Negotiation: a suggested first offer and questions for the seller
• Inspection list: points to check on this car
• Garage: keep the cars you looked at on your device
• Compare: see two cars side by side

ANALYSES
You can run 1 analysis as a guest. If you sign up with email you get 2 in total. After that, each analysis is unlocked by watching a short rewarded video. There are no in-app purchases. The app shows ads.

ABOUT PRICES
Prices are a market average and are not 100% accurate. Always do your own research. A score needs the asking price and mileage. If there is not enough data, no score or price is shown.

IMPORTANT
Results are estimates. They do not replace a professional inspection, an official valuation or an authorized service check. Have the car inspected before you buy.

PRIVACY
Vehicle details and photos are sent to AI services only with your consent. You can delete your account in the app: Settings, Profile, Delete Account.""",
    "whatsnew": """OtoSkor AI 1.1

• New ways to add a car: take a photo, pick from a list or add a listing by link, text or screenshot
• The score out of 10 now comes from a calculation engine, shown part by part
• Data confidence: see how much information the result is based on
• Average market price for the car's mileage
• Body diagram for repainted and replaced panels
• Redesigned negotiation, inspection list, garage and compare screens
• 1 analysis as a guest, 2 in total after sign-up, then by rewarded video""",
}
TEXTS = {"tr": TR, "en-US": EN, "en-GB": EN}

# Yalniz bu durumlardaki surum/uygulama bilgisi degistirilir. READY_FOR_DISTRIBUTION (canli) asla.
EDITABLE = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY"}
IN_REVIEW = {"WAITING_FOR_REVIEW", "IN_REVIEW", "CANCELING", "COMPLETING"}
CONTACT = {"contactFirstName": "ASC_CONTACT_FIRST", "contactLastName": "ASC_CONTACT_LAST",
           "contactPhone": "ASC_CONTACT_PHONE", "contactEmail": "ASC_CONTACT_EMAIL"}


# ---------------------------------------------------------------- cevrimdisi denetim
def read_notes():
    with open(NOTES_FILE, encoding="utf-8") as f:
        return f.read().strip()


def shot_files(lang):
    return sorted(glob.glob(os.path.join(SHOTS[lang], "*.jpg")))


def check():
    """Metin ve gorselleri Apple sinirlarina gore denetler; hata listesi dondurur."""
    from PIL import Image
    bad = []
    for loc, t in TEXTS.items():
        for key, limit in (("name", 30), ("subtitle", 30), ("promo", 170), ("description", 4000), ("whatsnew", 4000)):
            if not 0 < len(t[key]) <= limit:
                bad.append(f"{loc} {key}: {len(t[key])}/{limit} karakter")
        kw = t["keywords"]
        if len(kw.encode()) > 100:  # Apple: "100 bytes" (Turkce harf 2 bayt)
            bad.append(f"{loc} keywords: {len(kw.encode())}/100 bayt")
        words = kw.split(",")
        used = {w.strip(".,:&").lower() for w in (t["name"] + " " + t["subtitle"]).replace("İ", "i").split()}
        for w in words:
            if w != w.strip() or len(w) < 3 or w in used or words.count(w) > 1:
                bad.append(f"{loc} keywords: sorunlu kelime {w!r}")
    size = len(read_notes().encode())
    if not 0 < size <= 4000:
        bad.append(f"inceleme notu: {size}/4000 bayt")
    for lang in SHOTS:
        files = shot_files(lang)
        if lang == "tr" and not files:
            bad.append("ekran goruntusu yok: " + SHOTS["tr"])
        if len(files) > 10:
            bad.append(f"{SHOTS[lang]}: {len(files)} gorsel (en cok 10)")
        for p in files:
            with Image.open(p) as im:
                if im.size not in SHOT_SIZES or im.mode != "RGB":
                    bad.append(f"{p}: {im.size} {im.mode}")
    return bad


def require_check():
    bad = check()
    if bad:
        sys.exit("DENETIM HATASI:\n  - " + "\n  - ".join(bad))
    print("denetim tamam: metin sinirlari, inceleme notu ve gorseller uygun")


# ---------------------------------------------------------------- API
_sess = None


def token():
    import jwt
    raw = os.environ["ASC_KEY_P8_BASE64"].strip()
    pem = raw.encode() if "BEGIN" in raw else base64.b64decode("".join(raw.split()))
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
                      pem, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"]})


def api(method, path, ok404=False, **kw):
    global _sess
    import requests
    _sess = _sess or requests.Session()
    for attempt in range(4):
        r = _sess.request(method, API + path, headers={"Authorization": "Bearer " + token()}, timeout=120, **kw)
        if r.status_code < 300:
            return r.json() if r.text else {}
        if r.status_code == 404 and ok404:
            return {}
        # POST 5xx'te tekrarlanmaz: ayni kaydi/gonderimi iki kez olusturabilir (gonderim taslagi API ile silinemez)
        if (r.status_code < 500 and r.status_code != 429) or attempt == 3 or (method == "POST" and r.status_code >= 500):
            try:
                why = "; ".join(f"{e.get('code')}: {e.get('detail') or e.get('title')}" for e in r.json()["errors"])
            except Exception:
                why = "(yanit okunamadi)"
            sys.exit(f"{method} {path.split('?')[0]} -> {r.status_code} {why[:800]}")
        print(f"tekrar {attempt + 1}: {method} {path.split('?')[0]} -> {r.status_code}")
        time.sleep(8 * (attempt + 1))


def rel(kind, rid):
    return {"data": {"type": kind, "id": rid}}


def body(kind, attrs=None, rid=None, **rels):
    d = {"type": kind}
    if rid:
        d["id"] = rid
    if attrs is not None:
        d["attributes"] = attrs
    if rels:
        d["relationships"] = rels
    return {"data": d}


def vstate(v):
    a = v["attributes"]
    return a.get("appVersionState") or a.get("appStoreState")  # appStoreState API 3.3'te kullanimdan kalkti


def get_app():
    found = api("GET", f"/v1/apps?filter[bundleId]={BUNDLE}")["data"]
    if not found:
        sys.exit("Uygulama bulunamadi: " + BUNDLE)
    return found[0]["id"]


def get_versions(app):
    return api("GET", f"/v1/apps/{app}/appStoreVersions?filter[platform]=IOS&limit=50")["data"]


def live_version(versions):
    return next((v for v in versions if vstate(v) in ("READY_FOR_DISTRIBUTION", "READY_FOR_SALE")), None)


def locales():
    want = [x.strip() for x in os.environ.get("ASC_LOCALES", "").split(",") if x.strip()] or list(TEXTS)
    unknown = [x for x in want if x not in TEXTS]
    if unknown:
        sys.exit("ASC_LOCALES gecersiz: " + ", ".join(unknown))
    return want


# ---------------------------------------------------------------- metin + gorsel
def ensure_version(app):
    """1.1'i bulur ya da olusturur. Canli/incelemedeki surume dokunmaz."""
    versions = get_versions(app)
    release = os.environ.get("ASC_RELEASE_TYPE", "").strip() or "AFTER_APPROVAL"
    ver = next((v for v in versions if v["attributes"]["versionString"] == VERSION), None)
    if ver:
        if vstate(ver) not in EDITABLE:
            sys.exit(f"{VERSION} surumu su an duzenlenemez (durum: {vstate(ver)}). Hicbir sey degistirilmedi.")
        api("PATCH", f"/v1/appStoreVersions/{ver['id']}",
            json=body("appStoreVersions", {"releaseType": release}, ver["id"]))
    else:
        draft = next((v for v in versions if vstate(v) in EDITABLE), None)
        if draft:  # Apple ayni anda tek taslak surume izin verir: taslagin numarasini 1.1 yap
            print(f"taslak {draft['attributes']['versionString']} -> {VERSION}")
            ver = api("PATCH", f"/v1/appStoreVersions/{draft['id']}",
                      json=body("appStoreVersions", {"versionString": VERSION, "releaseType": release}, draft["id"]))["data"]
        else:
            ver = api("POST", "/v1/appStoreVersions", json=body(
                "appStoreVersions", {"platform": "IOS", "versionString": VERSION, "releaseType": release},
                app=rel("apps", app)))["data"]
            print(f"{VERSION} surumu olusturuldu")
    print("surum", VERSION, "| yayin turu:", release)
    return ver["id"], versions


def upsert_localization(list_path, kind, parent_kind, parent_key, parent_id, locale, attrs):
    # Liste her dilde yeniden okunur: bir dili eklemek Apple tarafinda es kaydi kendiliginden acabilir
    rows = api("GET", list_path + "?limit=50")["data"]
    row = next((x for x in rows if x["attributes"]["locale"].lower() == locale.lower()), None)
    if row is None and locale == "tr":
        row = next((x for x in rows if x["attributes"]["locale"].lower().startswith("tr")), None)
    if row is None:
        row = api("POST", f"/v1/{kind}", json=body(kind, {"locale": locale, **attrs},
                                                   **{parent_key: rel(parent_kind, parent_id)}))["data"]
    else:
        api("PATCH", f"/v1/{kind}/{row['id']}", json=body(kind, attrs, row["id"]))
    return row["id"]


def upload_shots(loc_id, files):
    path = f"/v1/appStoreVersionLocalizations/{loc_id}/appScreenshotSets"
    sset = next((x for x in api("GET", path + "?limit=50")["data"]
                 if x["attributes"]["screenshotDisplayType"] == SHOT_TYPE), None)
    if sset is None:
        sset = api("POST", "/v1/appScreenshotSets", json=body(
            "appScreenshotSets", {"screenshotDisplayType": SHOT_TYPE},
            appStoreVersionLocalization=rel("appStoreVersionLocalizations", loc_id)))["data"]
    sid = sset["id"]
    shots_path = f"/v1/appScreenshotSets/{sid}/appScreenshots?limit=50"
    sums = [hashlib.md5(open(p, "rb").read()).hexdigest() for p in files]
    old = api("GET", shots_path)["data"]
    if [x["attributes"].get("sourceFileChecksum") for x in old] == sums and shots_ready(old):
        print("  gorseller zaten guncel")
        return
    for x in old:
        api("DELETE", f"/v1/appScreenshots/{x['id']}")
    import requests
    for p, md5 in zip(files, sums):
        data = open(p, "rb").read()
        shot = api("POST", "/v1/appScreenshots", json=body(
            "appScreenshots", {"fileName": os.path.basename(p), "fileSize": len(data)},
            appScreenshotSet=rel("appScreenshotSets", sid)))["data"]
        for op in shot["attributes"]["uploadOperations"]:
            chunk = data[op["offset"]:op["offset"] + op["length"]]
            r = requests.request(op["method"], op["url"], data=chunk, timeout=300,
                                 headers={h["name"]: h["value"] for h in op["requestHeaders"]})
            if r.status_code >= 300:
                sys.exit(f"gorsel yuklenemedi {p} -> {r.status_code}")
        api("PATCH", f"/v1/appScreenshots/{shot['id']}", json=body(
            "appScreenshots", {"uploaded": True, "sourceFileChecksum": md5}, shot["id"]))
        print("  yuklendi", os.path.basename(p))
    for _ in range(40):  # Apple gorseli isler; islenmeden gonderim reddedilir
        rows = api("GET", shots_path)["data"]
        if shots_ready(rows):
            return
        if any((x["attributes"].get("assetDeliveryState") or {}).get("state") == "FAILED" for x in rows):
            sys.exit("Apple bir gorseli reddetti (assetDeliveryState=FAILED)")
        time.sleep(float(os.environ.get("ASC_POLL_SEC", "10")))
    sys.exit("Gorseller zamaninda islenmedi; birkac dakika sonra 'metin' modunu yeniden calistirin.")


def shots_ready(rows):
    return bool(rows) and all((x["attributes"].get("assetDeliveryState") or {}).get("state") == "COMPLETE" for x in rows)


def review_detail(vid):
    return api("GET", f"/v1/appStoreVersions/{vid}/appStoreReviewDetail", ok404=True).get("data")


def ensure_review_detail(vid, versions):
    cur = review_detail(vid)
    have = dict((cur or {}).get("attributes") or {})
    attrs = {"notes": read_notes()}
    if not have.get("demoAccountName"):  # panelde demo hesap girildiyse ona dokunma
        attrs["demoAccountRequired"] = False
    if not all(have.get(k) for k in CONTACT):
        live = live_version(versions)
        old = ((review_detail(live["id"]) if live else None) or {}).get("attributes") or {}
        for k, env in CONTACT.items():
            val = have.get(k) or os.environ.get(env, "").strip() or old.get(k)
            if val:
                attrs[k] = val
        missing = [k for k in CONTACT if not (have.get(k) or attrs.get(k))]
        if missing:
            print("::warning::Inceleme iletisim bilgisi eksik: " + ", ".join(missing) + " (App Store Connect'te doldurun)")
    if cur:
        api("PATCH", f"/v1/appStoreReviewDetails/{cur['id']}", json=body("appStoreReviewDetails", attrs, cur["id"]))
    else:
        api("POST", "/v1/appStoreReviewDetails", json=body(
            "appStoreReviewDetails", attrs, appStoreVersion=rel("appStoreVersions", vid)))
    print("inceleme notu yazildi")


def ensure_phased(vid):
    """Kademeli yayin: 7 gunde %1, 2, 5, 10, 20, 50, 100. Yayindan once durum INACTIVE'dir, Apple yayinda baslatir."""
    if api("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionPhasedRelease", ok404=True).get("data"):
        print("kademeli yayin: acik")
        return
    api("POST", "/v1/appStoreVersionPhasedReleases", json=body(
        "appStoreVersionPhasedReleases", {"phasedReleaseState": "INACTIVE"},
        appStoreVersion=rel("appStoreVersions", vid)))
    print("kademeli yayin acildi")


def metadata():
    require_check()
    app = get_app()
    vid, versions = ensure_version(app)
    infos = api("GET", f"/v1/apps/{app}/appInfos?limit=10")["data"]
    info = next((i for i in infos if (i["attributes"].get("state") or i["attributes"].get("appStoreState")) in EDITABLE), None)
    if info is None:  # ilk siradakini kullanmak canli kaydi hedefleyebilirdi
        sys.exit("Duzenlenebilir uygulama bilgisi yok (yalniz canli kayit var). Ad/alt baslik degistirilmedi.")
    update = any(vstate(v) in ("READY_FOR_DISTRIBUTION", "READY_FOR_SALE", "REPLACED_WITH_NEW_VERSION") for v in versions)
    for loc in locales():
        t = TEXTS[loc]
        upsert_localization(f"/v1/appInfos/{info['id']}/appInfoLocalizations", "appInfoLocalizations",
                            "appInfos", "appInfo", info["id"], loc,
                            {"name": t["name"], "subtitle": t["subtitle"], "privacyPolicyUrl": PRIVACY})
        attrs = {"description": t["description"], "keywords": t["keywords"], "promotionalText": t["promo"],
                 "supportUrl": SITE, "marketingUrl": DEV_SITE}
        if update:  # "Yenilikler" ilk surumde kabul edilmez
            attrs["whatsNew"] = t["whatsnew"]
        lid = upsert_localization(f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations",
                                  "appStoreVersionLocalizations", "appStoreVersions", "appStoreVersion", vid, loc, attrs)
        print("metin tamam:", loc)
        files = shot_files(loc[:2])
        if files:
            upload_shots(lid, files)
        else:
            print(f"  {loc}: ayri gorsel yok, atlandi")
    ensure_review_detail(vid, versions)
    ensure_phased(vid)
    print(f"TAMAM: {VERSION} hazirlandi. Incelemeye GONDERILMEDI (gondermek icin: submit).")


# ---------------------------------------------------------------- gonderim
def newest_build(app):
    """1.1'in EN YENI derlemesini dondurur. Yenisi bozuksa eskisine sessizce donmez."""
    want = os.environ.get("ASC_BUILD", "").strip()
    q = (f"/v1/builds?filter[app]={app}&filter[preReleaseVersion.version]={VERSION}"
         "&filter[preReleaseVersion.platform]=IOS&filter[expired]=false&sort=-uploadedDate&limit=20")
    if want:
        q += f"&filter[version]={want}"
    deadline = time.time() + 60 * float(os.environ.get("ASC_WAIT_MIN", "").strip() or 30)
    while True:
        rows = api("GET", q)["data"]
        state = rows[0]["attributes"].get("processingState") if rows else None
        if state == "VALID":
            b = rows[0]
            if b["attributes"].get("buildAudienceType") == "INTERNAL_ONLY":
                sys.exit("En yeni derleme yalniz ic test icin yuklenmis; App Store'a gonderilemez.")
            return b
        if state in ("FAILED", "INVALID"):
            sys.exit(f"En yeni derleme ({rows[0]['attributes']['version']}) {state}. Eski derleme GONDERILMEDI.")
        if time.time() > deadline:
            sys.exit(f"{VERSION} icin islenmis derleme yok (durum: {state or 'yuklenmemis'}). Once 'Build iOS' calismali.")
        print("derleme bekleniyor:", state or "henuz gorunmuyor")
        time.sleep(float(os.environ.get("ASC_POLL_SEC", "30")))


def submit():
    app = get_app()
    subs = api("GET", f"/v1/apps/{app}/reviewSubmissions?filter[platform]=IOS"
                      "&filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES,CANCELING,COMPLETING&limit=50")["data"]
    states = {s["attributes"]["state"] for s in subs}
    if states & IN_REVIEW:
        sys.exit("Zaten incelemede olan bir gonderim var; yenisi acilmadi.")
    if "UNRESOLVED_ISSUES" in states:
        sys.exit("Reddedilmis, cozulmemis bir gonderim var. App Store Connect > App Review'da yanitlayip yeniden gonderin.")
    versions = get_versions(app)
    ver = next((v for v in versions if v["attributes"]["versionString"] == VERSION), None)
    if ver is None or vstate(ver) not in EDITABLE | {"READY_FOR_REVIEW"}:
        sys.exit(f"{VERSION} gonderilebilir durumda degil: {vstate(ver) if ver else 'surum yok, once metin modunu calistirin'}")
    vid = ver["id"]

    # Eksikle gonderip geri cevrilmek yerine once kontrol et
    locs = api("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=50")["data"]
    empty = [x["attributes"]["locale"] for x in locs if not x["attributes"].get("description") or not x["attributes"].get("whatsNew")]
    if not locs or empty:
        sys.exit("Aciklama/yenilikler metni eksik: " + (", ".join(empty) or "dil yok") + ". Once metin modunu calistirin.")
    tr = next((x for x in locs if x["attributes"]["locale"].startswith("tr")), None)
    sets = api("GET", f"/v1/appStoreVersionLocalizations/{tr['id']}/appScreenshotSets?limit=50")["data"] if tr else []
    sset = next((s for s in sets if s["attributes"]["screenshotDisplayType"] == SHOT_TYPE), None)
    if not sset or not shots_ready(api("GET", f"/v1/appScreenshotSets/{sset['id']}/appScreenshots?limit=50")["data"]):
        sys.exit("Turkce ekran goruntuleri eksik ya da islenmemis.")
    detail = (review_detail(vid) or {}).get("attributes") or {}
    if not detail.get("notes") or not all(detail.get(k) for k in CONTACT):
        sys.exit("Inceleme notu ya da iletisim bilgisi eksik (App Store Connect > surum > App Review Information).")

    build = newest_build(app)
    linked = api("GET", f"/v1/appStoreVersions/{vid}/build", ok404=True).get("data")
    if not linked or linked["id"] != build["id"]:
        if vstate(ver) == "READY_FOR_REVIEW":
            sys.exit("Surum eski bir derlemeyle gonderim taslaginda. Taslagi App Store Connect'te kaldirip yeniden calistirin.")
        api("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", json=rel("builds", build["id"]))
    print("bagli derleme:", build["attributes"]["version"])
    ensure_phased(vid)

    # Bos taslak API ile silinemez: varsa yeniden kullan
    sub = next((s for s in subs if s["attributes"]["state"] == "READY_FOR_REVIEW"), None)
    if sub is None:
        sub = api("POST", "/v1/reviewSubmissions", json=body("reviewSubmissions", {"platform": "IOS"}, app=rel("apps", app)))["data"]
    items = api("GET", f"/v1/reviewSubmissions/{sub['id']}/items?include=appStoreVersion&limit=50")["data"]
    ids = [(((i.get("relationships") or {}).get("appStoreVersion") or {}).get("data") or {}).get("id") for i in items]
    if any(i != vid for i in ids):
        sys.exit("Gonderim taslaginda baska ogeler var; App Store Connect'te kontrol edin. Gonderilmedi.")
    if not ids:
        api("POST", "/v1/reviewSubmissionItems", json=body(
            "reviewSubmissionItems", reviewSubmission=rel("reviewSubmissions", sub["id"]),
            appStoreVersion=rel("appStoreVersions", vid)))
    api("PATCH", f"/v1/reviewSubmissions/{sub['id']}", json=body("reviewSubmissions", {"submitted": True}, sub["id"]))
    print(f"TAMAM: {VERSION} (derleme {build['attributes']['version']}) App Review'a gonderildi")


def withdraw():
    """Yalniz sirada bekleyen (incelemesi baslamamis) gonderimi geri ceker."""
    app = get_app()
    subs = api("GET", f"/v1/apps/{app}/reviewSubmissions?filter[platform]=IOS&filter[state]=WAITING_FOR_REVIEW,IN_REVIEW,CANCELING&limit=10")["data"]
    if any(s["attributes"]["state"] == "IN_REVIEW" for s in subs):
        sys.exit("Inceleme baslamis; geri cekilmedi.")
    for s in subs:
        if s["attributes"]["state"] == "WAITING_FOR_REVIEW":
            api("PATCH", f"/v1/reviewSubmissions/{s['id']}", json=body("reviewSubmissions", {"canceled": True}, s["id"]))
            print("geri cekme istendi")
    for _ in range(40):
        ver = next((v for v in get_versions(app) if v["attributes"]["versionString"] == VERSION), None)
        if ver and vstate(ver) in EDITABLE:
            print("TAMAM:", VERSION, "yeniden duzenlenebilir:", vstate(ver))
            return
        time.sleep(15)
    sys.exit("Geri cekme henuz tamamlanmadi; durum moduyla bakin.")


def status():
    app = get_app()
    for v in get_versions(app):
        print("surum", v["attributes"]["versionString"], vstate(v), v["attributes"].get("releaseType") or "")
    for b in api("GET", f"/v1/builds?filter[app]={app}&include=preReleaseVersion&sort=-uploadedDate&limit=5")["data"]:
        a = b["attributes"]
        print("derleme", a.get("version"), a.get("processingState"), a.get("uploadedDate"))
    for s in api("GET", f"/v1/apps/{app}/reviewSubmissions?filter[platform]=IOS&limit=10")["data"]:
        print("gonderim", s["attributes"]["state"], s["attributes"].get("submittedDate") or "")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "metin"
    modes = {"kontrol": require_check, "durum": status, "metin": metadata, "submit": submit, "geri-cek": withdraw}
    if mode not in modes:
        sys.exit("mod gecersiz: " + mode + " (" + ", ".join(modes) + ")")
    modes[mode]()
