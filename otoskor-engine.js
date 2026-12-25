/* OtoSkor hesap motoru v2 — saf fonksiyonlar, ağ ve yapay zekâ YOK.
 * İlke: aynı girdi = aynı sonuç. Bilinmeyen bilgi "iyi" ya da "orta" sayılmaz; puana girmez, veri güvenini düşürür.
 * Ağırlıklar ve eğriler BAŞLANGIÇ parametresidir (PARAM); uzman/veri kalibrasyonu yapılmadan kesin kabul edilmemeli. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OtoEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DAY = 86400000;
  var PARAM = {
    surum: '2.0.0-kalibrasyonsuz',
    agirlik: { mekanik: 25, fiyat: 25, kmYas: 15, bakim: 15, risk: 10, yakit: 10 },
    // fiyat / piyasa medyanı -> puan
    fiyatEgri: [[0.9, 10], [1.0, 7.5], [1.1, 5], [1.25, 2], [1.4, 0]],
    supheliUcuz: 0.75,
    // yıllık ortalama km -> puan
    yillikKmEgri: [[10000, 9], [15000, 7.5], [20000, 6], [30000, 3.5], [45000, 1]],
    toplamKmCeza: [[100000, 0], [200000, 2], [300000, 4]],
    yasCeza: [[8, 0], [15, 1.5], [25, 3]],
    minIlan: 5, maksIlanGun: 60, tamKapsam: 60, onKapsam: 40
  };
  var SEV = { high: 3, medium: 2, low: 1 };
  // Kaynak türü -> kanıt ağırlığı. Forum tek başına "doğrulanmış" olamaz.
  var KAYNAK = { uretici: 1, resmi: 1, saglayici: 0.8, uzman: 0.7, yayin: 0.6, forum: 0.3 };

  function num(v) { if (v === '' || v == null) return null; var n = Number(v); return isFinite(n) ? n : null; }
  function pos(v) { var n = num(v); return n != null && n > 0 ? n : null; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function interp(t, x) {
    if (x <= t[0][0]) return t[0][1];
    for (var i = 1; i < t.length; i++) if (x <= t[i][0]) {
      var a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
    return t[t.length - 1][1];
  }
  function norm(s) {
    return String(s == null ? '' : s).replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase()
      .replace(/ı/g, 'i').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.]+/g, ' ').trim();
  }
  function pct(s, p) { var i = (s.length - 1) * p, l = Math.floor(i), h = Math.ceil(i); return s[l] + (s[h] - s[l]) * (i - l); }

  /* ---- 1) Araç kimliği ---- */
  var YAKIT = ['benzin', 'dizel', 'lpg', 'hibrit', 'elektrik'];
  var VITES = ['manuel', 'otomatik', 'yari-otomatik', 'cvt', 'cift-kavrama'];
  var HASAR = ['yok', 'boya', 'degisen', 'agir'];
  function normalizeCar(c, now) {
    c = c || {};
    var o = {
      brand: String(c.brand || '').trim(), model: String(c.model || '').trim(), year: pos(c.year), km: num(c.km), price: pos(c.price),
      engine: String(c.engine || '').trim(), fuel: YAKIT.indexOf(c.fuel) >= 0 ? c.fuel : '', trans: VITES.indexOf(c.trans) >= 0 ? c.trans : '',
      damage: HASAR.indexOf(c.damage) >= 0 ? c.damage : ''
    };
    if (o.km != null && o.km <= 0) o.km = null;
    var eksik = [], celiski = [];
    ['km', 'price', 'engine', 'fuel', 'trans', 'damage'].forEach(function (k) { if (!o[k]) eksik.push(k); });
    var txt = ' ' + norm(o.model + ' ' + o.engine) + ' ';
    var dizel = /\b(tdi|tdci|dci|crdi|hdi|bluehdi|cdti|jtd|multijet|d 4d|dizel)\b/.test(txt);
    var benzin = /\b(tsi|tfsi|tce|puretech|ecoboost|t gdi|mpi|benzin)\b/.test(txt);
    if (dizel && (o.fuel === 'benzin' || o.fuel === 'elektrik' || o.fuel === 'lpg')) celiski.push('motor-yakit');
    if (benzin && (o.fuel === 'dizel' || o.fuel === 'elektrik')) celiski.push('motor-yakit');
    if (o.fuel === 'elektrik' && o.trans === 'manuel') celiski.push('yakit-vites');
    var yil = new Date(now).getUTCFullYear();
    o.age = o.year ? Math.max(0, yil - o.year) : null;
    if (o.year && o.year > yil + 1) celiski.push('yil');
    return { car: o, eksik: eksik, celiski: celiski };
  }

  /* ---- 2) Piyasa ---- */
  /** listings: [{id?,price,km?,year?,ts?(ms)}]. Kaynak hukuka uygun olmalı; motor veri çekmez. */
  function marketStats(listings, now, kaynak) {
    var seen = {}, eski = 0, mukerrer = 0, tarihsiz = 0;
    var l = (listings || []).filter(function (x) { return x && pos(x.price); }).filter(function (x) {
      var k = x.id ? 'i' + x.id : 'p' + [x.price, x.km, x.year].join('|');
      if (seen[k]) { mukerrer++; return false; } seen[k] = 1; return true;
    }).filter(function (x) {
      if (!x.ts) { tarihsiz++; return true; }
      if (now - x.ts > PARAM.maksIlanGun * DAY) { eski++; return false; } return true;
    });
    var p = l.map(function (x) { return Number(x.price); }).sort(function (a, b) { return a - b; }), ham = p.length;
    if (p.length >= 6) {
      var q1 = pct(p, .25), q3 = pct(p, .75), iq = q3 - q1;
      p = p.filter(function (x) { return x >= q1 - 1.5 * iq && x <= q3 + 1.5 * iq; });
    }
    var ts = l.map(function (x) { return x.ts || 0; }).filter(Boolean).sort(function (a, b) { return a - b; });
    return finishMarket({
      n: p.length, min: p.length ? pct(p, .1) : 0, p25: p.length ? pct(p, .25) : 0, median: p.length ? pct(p, .5) : 0, p75: p.length ? pct(p, .75) : 0, max: p.length ? pct(p, .9) : 0,
      asOf: ts.length ? ts[Math.floor(ts.length / 2)] : null, kaynak: kaynak || '', aykiri: ham - p.length, mukerrer: mukerrer, eski: eski, tarihsiz: tarihsiz
    }, now);
  }
  /** Sunucunun hazır özetini aynı biçime çevirir. Medyan yoksa aralık ortası kullanılır ve "tahminiMedyan" işaretlenir. */
  function marketFromSummary(s, now) {
    s = s || {}; var min = pos(s.min) || 0, max = pos(s.max) || 0, med = pos(s.median), tah = !med && min && max;
    if (!med) med = min && max ? (min + max) / 2 : 0;
    return finishMarket({ n: pos(s.count) || 0, min: min, p25: pos(s.p25) || (min + med) / 2, median: med, p75: pos(s.p75) || (max + med) / 2, max: max, est: pos(s.est) || 0, asOf: pos(s.asOf), kaynak: s.source || '', tahminiMedyan: !!tah, gevsek: !!s.relaxed }, now);
  }
  function finishMarket(m, now) {
    m.gun = m.asOf ? Math.max(0, Math.floor((now - m.asOf) / DAY)) : null;
    m.guncel = m.gun != null && m.gun <= PARAM.maksIlanGun;
    m.yeterli = m.n >= PARAM.minIlan && m.median > 0 && (m.gun == null || m.guncel);
    var g = 0;
    if (m.yeterli) {
      g = clamp(m.n / 20, .25, 1);
      g *= m.gun == null ? .6 : clamp(1 - m.gun / 90, .35, 1);
      var spread = (m.max - m.min) / m.median; if (spread > .5) g *= .75;
      if (m.tahminiMedyan) g *= .8; if (m.gevsek) g *= .6;
    }
    m.guven = Math.round(g * 100);
    ['min', 'p25', 'median', 'p75', 'max'].forEach(function (k) { m[k] = Math.round(m[k] / 1000) * 1000; });
    return m;
  }

  /* ---- 3) Kaynaklı katalog ---- */
  function validateRecord(r) {
    var e = [];
    ['id', 'tur', 'kapsam', 'baslik', 'kaynak_turu', 'kaynak_adi', 'kaynak_url', 'guncelleme', 'durum'].forEach(function (k) { if (!r || !r[k]) e.push('eksik:' + k); });
    if (!r) return e;
    if (r.kaynak_url && !/^https:\/\//.test(r.kaynak_url)) e.push('url');
    if (r.kaynak_turu && !(r.kaynak_turu in KAYNAK)) e.push('kaynak_turu');
    if (['dogrulandi', 'kaynakli', 'aday'].indexOf(r.durum) < 0) e.push('durum');
    if (r.durum === 'dogrulandi' && ['uretici', 'resmi'].indexOf(r.kaynak_turu) < 0) e.push('dogrulama-kaynagi-zayif');
    if (r.guncelleme && isNaN(Date.parse(r.guncelleme))) e.push('tarih');
    if (r.tur === 'sorun' && !SEV[r.siddet]) e.push('siddet');
    if (r.tur === 'deger' && !(['mekanik', 'bakim', 'yakit'].indexOf(r.alan) >= 0 && r.puan >= 0 && r.puan <= 10)) e.push('deger');
    var k = r.kapsam || {}; if (!(k.motor && k.motor.length) && !(k.sanziman && k.sanziman.length)) e.push('kapsam-varyant-belirsiz');
    return e;
  }
  function has(list, txt) { return list.some(function (w) { return (' ' + txt + ' ').indexOf(' ' + norm(w) + ' ') >= 0; }); }
  function matchCatalog(car, cat, now) {
    var txt = norm(car.model + ' ' + car.engine), b = norm(car.brand);
    return (cat || []).filter(function (r) {
      if (validateRecord(r).length || r.durum === 'aday') return false;
      if (r.gecerli_son && Date.parse(r.gecerli_son) < now) return false;
      var k = r.kapsam;
      if (k.marka && k.marka.length && !k.marka.some(function (m) { return norm(m) === b; })) return false;
      if (k.motor && k.motor.length && !has(k.motor, txt)) return false;
      if (k.sanziman && k.sanziman.length && !has(k.sanziman, txt)) return false;
      if (car.year && ((k.yil_min && car.year < k.yil_min) || (k.yil_max && car.year > k.yil_max))) return false;
      return true;
    });
  }

  /* ---- 4) Puan ---- */
  function kmYas(car) {
    if (car.km == null || car.age == null) return null;
    var y = car.km / Math.max(1, car.age), s = interp(PARAM.yillikKmEgri, y) - interp(PARAM.toplamKmCeza, car.km) - interp(PARAM.yasCeza, car.age);
    if (car.age >= 5 && y < 3000) s = Math.min(s, 6);
    return clamp(s, 0, 10);
  }
  /** Kıyas fiyatı: aracın kilometresine göre tahmin varsa o, yoksa ortanca. */
  function ref(m) { return m.est || m.median; }
  function fiyat(car, m) {
    if (!car.price || !m || !m.yeterli) return null;
    var r = car.price / ref(m), s = interp(PARAM.fiyatEgri, r);
    return r < PARAM.supheliUcuz ? Math.min(s, 6) : s;
  }
  function evaluate(input) {
    var now = input.now; if (!isFinite(now)) throw new Error('now gerekli');
    var nc = normalizeCar(input.car, now), car = nc.car, m = input.market || null;
    var rec = matchCatalog(car, input.catalog, now), uyari = [], sorun = rec.filter(function (r) { return r.tur === 'sorun'; });
    var S = { mekanik: null, fiyat: fiyat(car, m), kmYas: kmYas(car), bakim: null, risk: null, yakit: null };
    rec.forEach(function (r) { if (r.tur === 'deger') S[r.alan] = r.puan; });
    var HP = { yok: 10, boya: 7.5, degisen: 5, agir: 0 };
    // Risk yalnızca hasar beyanı ya da katalog kaydı varsa puanlanır: "kayıt bulunamadı" risksiz demek değildir.
    if (car.damage || sorun.length) {
      var ceza = sorun.reduce(function (a, r) { return a + SEV[r.siddet] * 1.5 * KAYNAK[r.kaynak_turu]; }, 0);
      S.risk = clamp((car.damage ? HP[car.damage] : 7) - ceza, 0, 10);
    }
    var W = PARAM.agirlik, kaps = 0, top = 0, kF = 0, tF = 0, bil = [];
    Object.keys(W).forEach(function (k) {
      var s = S[k];
      if (s != null) { kaps += W[k]; top += W[k] * s; if (k !== 'fiyat') { kF += W[k]; tF += W[k] * s; } }
      bil.push({ k: k, agirlik: W[k], puan: s == null ? null : r1(s) });
    });
    var ham = kaps ? top / kaps : null, agir = car.damage === 'agir';
    if (ham != null && agir) ham = Math.min(ham, 3);
    var durum = kaps >= PARAM.tamKapsam ? 'tam' : kaps >= PARAM.onKapsam ? 'on' : 'yetersiz';

    if (car.price && m && m.yeterli && car.price / ref(m) < PARAM.supheliUcuz) uyari.push('supheli-ucuz');
    if (car.age >= 5 && car.km != null && car.km / car.age < 3000) uyari.push('km-dogrula');
    if (!car.damage) uyari.push('hasar-bilinmiyor');
    if (agir) uyari.push('agir-hasar');
    if (m && m.gun != null && !m.guncel) uyari.push('piyasa-eski');
    nc.celiski.forEach(function (c) { uyari.push('celiski:' + c); });

    var yuksek = agir || uyari.indexOf('supheli-ucuz') >= 0 || sorun.some(function (r) { return r.siddet === 'high' && KAYNAK[r.kaynak_turu] >= .6; });
    var risk = yuksek ? 'yuksek' : (sorun.length || car.damage === 'degisen' || uyari.indexOf('km-dogrula') >= 0) ? 'orta' : (car.damage && rec.length) ? 'dusuk' : 'bilinmiyor';

    // Satın alma tavsiyesi puandan ayrıdır: iyi araç + aşırı fiyat = uygun değil.
    var tavsiye = 'yetersiz';
    if (durum !== 'yetersiz') {
      if (agir) tavsiye = 'uzak-dur';
      else if (S.fiyat != null && S.fiyat < 3) tavsiye = 'fiyat-yuksek';
      else if (yuksek || nc.celiski.length || ham < 5) tavsiye = 'dikkat';
      else tavsiye = ham >= 7.5 && durum === 'tam' ? 'uygun' : 'incele';
    }
    var kimlik = ['engine', 'fuel', 'trans', 'km'].filter(function (k) { return car[k]; }).length / 4;
    var g = { kapsam: kaps, piyasa: m ? m.guven : 0, kimlik: Math.round(kimlik * 100), tutarlilik: nc.celiski.length ? 0 : 100 };
    var guven = Math.round(g.kapsam * .4 + g.piyasa * .3 + g.kimlik * .2 + g.tutarlilik * .1);
    return {
      surum: PARAM.surum, durum: durum, puan: durum === 'yetersiz' ? null : r1(ham), aracPuani: kF ? r1(tF / kF) : null, fiyatPuani: S.fiyat == null ? null : r1(S.fiyat),
      kirilim: bil, kapsam: kaps, guven: { yuzde: guven, seviye: guven >= 70 ? 'yuksek' : guven >= 45 ? 'orta' : 'dusuk', detay: g },
      risk: risk, tavsiye: tavsiye, uyari: uyari, eksik: nc.eksik,
      dusuren: bil.filter(function (b) { return b.puan != null && b.puan < 5; }).sort(function (a, b) { return b.agirlik * (10 - b.puan) - a.agirlik * (10 - a.puan); }).map(function (b) { return b.k; }),
      sorunlar: sorun.map(function (r) { return { id: r.id, baslik: r.baslik, aciklama: r.aciklama || '', siddet: r.siddet, durum: r.durum, kaynak: r.kaynak_adi, url: r.kaynak_url, tarih: r.guncelleme }; }),
      pazarlik: pazarlik(car, m)
    };
  }
  function pazarlik(car, m) {
    if (!m || !m.yeterli || !car.price) return null;
    var ust = Math.min(car.price, ref(m)), alt = m.est ? ust * .95 : Math.min(m.p25, ust * .97);
    return { alt: Math.round(alt / 1000) * 1000, ust: Math.round(ust / 1000) * 1000 };
  }

  /* ---- 5) Yapay zekâ çıktısı denetimi ---- */
  function checkAi(raw, ctx) {
    ctx = ctx || {}; var f = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, bayrak: ['bos'] };
    var m = ctx.market, c = ctx.car || {}, sp = raw.specs || {}, y = norm(sp.fuel || sp.fuel_type), t = norm(sp.transmission);
    if ((!m || !m.yeterli) && (pos(raw.price_min) || pos(raw.price_max) || (raw.negotiation && pos(raw.negotiation.offer_tl)))) f.push('dayanaksiz-fiyat');
    if (c.fuel && y) {
      var es = { benzin: /benzin|gasoline|petrol/, dizel: /dizel|diesel/, lpg: /lpg/, hibrit: /hibrit|hybrid/, elektrik: /elektrik|electric/ }[c.fuel];
      if (es && !es.test(y)) f.push('yakit-celiski');
    }
    if (c.trans && t && ((c.trans === 'manuel') !== /manuel|manual|duz/.test(t))) f.push('vites-celiski');
    if ((Array.isArray(raw.issues) ? raw.issues : []).some(function (i) { return i && i.issue && !i.source; })) f.push('kaynaksiz-sorun');
    if (raw.ownership_annual || (Array.isArray(raw.ownership_detail) && raw.ownership_detail.length)) f.push('masraf-tahmini');
    return { ok: true, bayrak: f };
  }
  return { PARAM: PARAM, normalizeCar: normalizeCar, marketStats: marketStats, marketFromSummary: marketFromSummary, validateRecord: validateRecord, matchCatalog: matchCatalog, evaluate: evaluate, checkAi: checkAi };
});
