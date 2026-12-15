#!/usr/bin/env python3
"""OtoSkor AI - App Store Connect: Turkce mağaza metni + iPhone ekran görüntüleri.

Gerekli ortam değişkenleri (GitHub secret'lari): ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64
Bundle: com.otoskor.analiz  |  Ekranlar: mobile/store-ios/shots/*.jpg (1290x2796, APP_IPHONE_67)
"""
import base64
import glob
import hashlib
import os
import sys
import time

import jwt
import requests

BUNDLE = "com.otoskor.analiz"
API = "https://api.appstoreconnect.apple.com"
KEY_ID = os.environ["ASC_KEY_ID"]
ISSUER = os.environ["ASC_ISSUER_ID"]
RAW = os.environ["ASC_KEY_P8_BASE64"].strip()
PEM = RAW.encode() if "BEGIN" in RAW else base64.b64decode("".join(RAW.split()))
SITE = "https://sedomem.github.io/otoskor-ai/"
DEV_SITE = "https://otoskor.sedomem.workers.dev"  # app-ads.txt burada (Cloudflare worker)
PRIVACY = SITE + "privacy.html"

NAME = "OtoSkor AI: Araç Analizi"
SUBTITLE = "İkinci el araç analizi"
KEYWORDS = "ikinci el,araç analiz,araba,ekspertiz,otomobil,alınır mı,araç değeri,kilometre,pazarlık,yapay zeka"
DESCRIPTION = """OtoSkor AI, ikinci el araç alırken yapay zekâ ile ön değerlendirme yapar. Aracın marka, model, yıl ve kilometre bilgisini girin ya da ilan fotoğrafını yükleyin; uygulama size şunları gösterir:

• "Alınır mı?" skoru (10 üzerinden) ve kısa özet
• Güvenilirlik, yakıt verimi, fiyat uygunluğu, yaş/fiyat ve popülerlik puanları
• Tahmini fiyat aralığı ve kilometreye göre düzeltme
• Tahmini yıllık sahiplik maliyeti ve değer kaybı
• Bilinen kronik sorunlar
• Pazarlık için önerilen ilk teklif, kullanılacak argümanlar ve satıcıya sorulacak sorular
• Ekspertizde kontrol edilecek noktalar
• İki aracı yan yana karşılaştırma
• Fotoğrafla araç tanıma ve hasar analizi

Önemli: Sonuçlar yapay zekâ tahminidir. Ekspertiz, yasal değerleme ya da yetkili servis kontrolünün yerini tutmaz. Satın almadan önce mutlaka yetkili ekspertiz yaptırın. Gösterilen fiyatlar güncel ilan fiyatı değildir.

Temel analiz ücretsizdir; detaylı analizler paketlerle açılır."""
WHATS_NEW = "İlk sürüm."
PROMO = "Alınmadan önce aracı yapay zekâ ile ön değerlendirin."

sess = requests.Session()


def token():
    now = int(time.time())
    return jwt.encode(
        {"iss": ISSUER, "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
        PEM, algorithm="ES256", headers={"kid": KEY_ID})


def api(method, path, **kw):
    for attempt in range(4):
        headers = {"Authorization": "Bearer " + token()}
        if "json" in kw:
            headers["Content-Type"] = "application/json"
        r = sess.request(method, API + path, headers=headers, timeout=120, **kw)
        if r.status_code < 300:
            return r.json() if r.text else {}
        if r.status_code < 500 or attempt == 3:
            sys.exit(f"{method} {path} -> {r.status_code}: {r.text[:800]}")
        print(f"retry {attempt + 1}: {method} {path} -> {r.status_code}")
        time.sleep(8)


def rel(kind, rid):
    return {"data": {"type": kind, "id": rid}}


def main():
    app = api("GET", f"/v1/apps?filter[bundleId]={BUNDLE}")["data"][0]["id"]
    print("app", app)

    # ---- Surum (1.0) ----
    versions = api("GET", f"/v1/apps/{app}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
    editable = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"}
    ver = next((v for v in versions if v["attributes"]["appStoreState"] in editable), None)
    if ver is None:
        ver = api("POST", "/v1/appStoreVersions", json={"data": {
            "type": "appStoreVersions",
            "attributes": {"platform": "IOS", "versionString": "1.0"},
            "relationships": {"app": rel("apps", app)}}})["data"]
    vid = ver["id"]
    print("version", vid, ver["attributes"]["appStoreState"])

    # ---- Surum metni (tr) ----
    vattrs = {"description": DESCRIPTION, "keywords": KEYWORDS[:100], "promotionalText": PROMO,
              "supportUrl": SITE, "marketingUrl": DEV_SITE, "whatsNew": None}
    vattrs = {k: v for k, v in vattrs.items() if v is not None}
    locs = api("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations")["data"]
    loc = next((x for x in locs if x["attributes"]["locale"].lower().startswith("tr")), None)
    if loc is None:
        loc = api("POST", "/v1/appStoreVersionLocalizations", json={"data": {
            "type": "appStoreVersionLocalizations", "attributes": {"locale": "tr", **vattrs},
            "relationships": {"appStoreVersion": rel("appStoreVersions", vid)}}})["data"]
    else:
        api("PATCH", f"/v1/appStoreVersionLocalizations/{loc['id']}", json={"data": {
            "type": "appStoreVersionLocalizations", "id": loc["id"], "attributes": vattrs}})
    lid = loc["id"]
    print("version localization", lid)

    # ---- Uygulama bilgisi (ad, alt baslik, gizlilik url) ----
    info = api("GET", f"/v1/apps/{app}/appInfos")["data"][0]["id"]
    iattrs = {"name": NAME, "subtitle": SUBTITLE, "privacyPolicyUrl": PRIVACY}
    ils = api("GET", f"/v1/appInfos/{info}/appInfoLocalizations")["data"]
    il = next((x for x in ils if x["attributes"]["locale"].lower().startswith("tr")), None)
    if il is None:
        api("POST", "/v1/appInfoLocalizations", json={"data": {
            "type": "appInfoLocalizations", "attributes": {"locale": "tr", **iattrs},
            "relationships": {"appInfo": rel("appInfos", info)}}})
    else:
        api("PATCH", f"/v1/appInfoLocalizations/{il['id']}", json={"data": {
            "type": "appInfoLocalizations", "id": il["id"], "attributes": iattrs}})
    print("app info localization ok")

    # ---- iPhone 6.9" ekran goruntuleri ----
    sets = api("GET", f"/v1/appStoreVersionLocalizations/{lid}/appScreenshotSets")["data"]
    sset = next((x for x in sets if x["attributes"]["screenshotDisplayType"] == "APP_IPHONE_67"), None)
    if sset is None:
        sset = api("POST", "/v1/appScreenshotSets", json={"data": {
            "type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
            "relationships": {"appStoreVersionLocalization": rel("appStoreVersionLocalizations", lid)}}})["data"]
    sid = sset["id"]
    for old in api("GET", f"/v1/appScreenshotSets/{sid}/appScreenshots")["data"]:
        api("DELETE", f"/v1/appScreenshots/{old['id']}")

    for path in sorted(glob.glob("mobile/store-ios/shots/*.jpg")):
        data = open(path, "rb").read()
        shot = api("POST", "/v1/appScreenshots", json={"data": {
            "type": "appScreenshots",
            "attributes": {"fileName": os.path.basename(path), "fileSize": len(data)},
            "relationships": {"appScreenshotSet": rel("appScreenshotSets", sid)}}})["data"]
        for op in shot["attributes"]["uploadOperations"]:
            chunk = data[op["offset"]:op["offset"] + op["length"]]
            hdrs = {h["name"]: h["value"] for h in op["requestHeaders"]}
            r = requests.request(op["method"], op["url"], headers=hdrs, data=chunk, timeout=300)
            if r.status_code >= 300:
                sys.exit(f"upload {path} -> {r.status_code}: {r.text[:300]}")
        api("PATCH", f"/v1/appScreenshots/{shot['id']}", json={"data": {
            "type": "appScreenshots", "id": shot["id"],
            "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
        print("uploaded", os.path.basename(path))

    print("TAMAM: metin + ekran goruntuleri yuklendi")


if __name__ == "__main__" and len(sys.argv) == 1:
    main()


def submit():
    """Build 10'u surume bagla ve App Review'a gonder."""
    app = api("GET", f"/v1/apps?filter[bundleId]={BUNDLE}")["data"][0]["id"]
    vers = api("GET", f"/v1/apps/{app}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
    vid = next(v["id"] for v in vers if v["attributes"]["appStoreState"] == "PREPARE_FOR_SUBMISSION")
    builds = api("GET", f"/v1/builds?filter[app]={app}&sort=-uploadedDate&limit=10")["data"]
    build = next((b for b in builds if b["attributes"].get("processingState") == "VALID"), None)
    if build is None:
        sys.exit("Build henuz islenmedi (processingState != VALID).")
    api("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", json=rel("builds", build["id"]))
    print("build", build["attributes"]["version"], "surume baglandi")
    info = api("GET", f"/v1/apps/{app}/appInfos")["data"][0]["id"]
    api("PATCH", f"/v1/appInfos/{info}/relationships/primaryCategory", json=rel("appCategories", "UTILITIES"))
    print("kategori: UTILITIES")
    sub = api("POST", "/v1/reviewSubmissions", json={"data": {
        "type": "reviewSubmissions", "attributes": {"platform": "IOS"},
        "relationships": {"app": rel("apps", app)}}})["data"]
    api("POST", "/v1/reviewSubmissionItems", json={"data": {
        "type": "reviewSubmissionItems",
        "relationships": {"reviewSubmission": rel("reviewSubmissions", sub["id"]),
                          "appStoreVersion": rel("appStoreVersions", vid)}}})
    api("PATCH", f"/v1/reviewSubmissions/{sub['id']}", json={"data": {
        "type": "reviewSubmissions", "id": sub["id"], "attributes": {"submitted": True}}})
    print("TAMAM: App Review'a gonderildi")


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "submit":
    submit()
