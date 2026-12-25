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
    surum: '2.1.0-kalibrasyonsuz',
    agirlik: { mekanik: 25, fiyat: 25, kmYas: 15, bakim: 15, risk: 10, yakit: 10 },
    // fiyat / piyasa medyanı -> puan
    fiyatEgri: [[0.9, 10], [1.0, 7.5], [1.1, 5], [1.25, 2], [1.4, 0]],
    supheliUcuz: 0.75,
    // yıllık ortalama km -> puan
    yillikKmEgri: [[10000, 9], [15000, 7.5], [20000, 6], [30000, 3.5], [45000, 1]],
    toplamKmCeza: [[100000, 0], [200000, 2], [300000, 4]],
    yasCeza: [[8, 0], [15, 1.5], [25, 3]],
    // hasar beyanı -> risk puanı; kaporta şemasında ilk parçadan sonraki her parça ayrıca düşürür (tavan ağır basar)
    hasar: { yok: 10, boya: 7.5, degisen: 5, agir: 0 }, parca: { boya: 0.5, degisen: 1, tavanBoya: 2, tavanDegisen: 3.5 }, cokParca: 4, katalogTavan: 5,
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
  var PARCA = ['kaput', 'tavan', 'bagaj', 'sol_cam', 'sag_cam', 'sol_ka', 'sag_ka', 'sol_kr', 'sag_kr', 'sol_ar', 'sag_ar'];
  /** Şemadan yalnızca geçerli parçaları alır: 1 boyalı, 2 değişen. */
  function cleanParts(p) {
    var o = {}; PARCA.forEach(function (k) { var v = p && p[k]; if (v === 1 || v === 2) o[k] = v; }); return o;
  }
  /** En ağır durum kazanır. Hiçbir beyan yoksa '' (bilinmiyor) döner; hasarsız sayılmaz. */
  function damageOf(parts, heavy, clean) {
    var p = cleanParts(parts), v = Object.keys(p).map(function (k) { return p[k]; });
    return heavy ? 'agir' : v.indexOf(2) >= 0 ? 'degisen' : v.length ? 'boya' : clean ? 'yok' : '';
  }
  function damageScore(car) {
    var P = PARAM.parca, taban = PARAM.hasar[car.damage], ks = Object.keys(car.parts);
    if (!ks.length || car.damage === 'agir') return taban;
    var top = ks.reduce(function (a, k) { var b = car.parts[k] === 1; return a + (k === 'tavan' ? (b ? P.tavanBoya : P.tavanDegisen) : b ? P.boya : P.degisen); }, 0);
    return clamp(taban - (top - (car.damage === 'boya' ? P.boya : P.degisen)), 0.5, 10);
  }
  function normalizeCar(c, now) {
    c = c || {};
    var o = {
      brand: String(c.brand || '').trim(), model: String(c.model || '').trim(), year: pos(c.year), km: num(c.km), price: pos(c.price),
      engine: String(c.engine || '').trim(), trim: String(c.trim || '').trim(), fuel: YAKIT.indexOf(c.fuel) >= 0 ? c.fuel : '', trans: VITES.indexOf(c.trans) >= 0 ? c.trans : '',
      parts: cleanParts(c.parts), damage: HASAR.indexOf(c.damage) >= 0 ? c.damage : ''
    };
    var beyan = damageOf(o.parts); if (HASAR.indexOf(beyan) > HASAR.indexOf(o.damage)) o.damage = beyan;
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
    var txt = norm([car.model, car.engine, car.trim].join(' ')), b = norm(car.brand);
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
  /** Aynı sistemin (grup; yazılmadıysa şanzıman) kayıtlarından yalnız en ağırı sayılır; toplam düşüşün tavanı vardır. */
  function katalogCeza(l) {
    var g = {};
    l.forEach(function (r) { var k = r.grup || (r.kapsam.sanziman && r.kapsam.sanziman.length ? 'sanziman' : r.id); g[k] = Math.max(g[k] || 0, SEV[r.siddet] * 1.5 * KAYNAK[r.kaynak_turu]); });
    return Math.min(PARAM.katalogTavan, Object.keys(g).reduce(function (a, k) { return a + g[k]; }, 0));
  }
  function evaluate(input) {
    var now = input.now; if (!isFinite(now)) throw new Error('now gerekli');
    var nc = normalizeCar(input.car, now), car = nc.car, m = input.market || null;
    var rec = matchCatalog(car, input.catalog, now), uyari = [], sorun = rec.filter(function (r) { return r.tur === 'sorun'; });
    var S = { mekanik: null, fiyat: fiyat(car, m), kmYas: kmYas(car), bakim: null, risk: null, yakit: null };
    rec.forEach(function (r) { if (r.tur === 'deger') S[r.alan] = r.puan; });
    // Risk yalnızca hasar beyanı ya da katalog kaydı varsa puanlanır: "kayıt bulunamadı" risksiz demek değildir.
    if (car.damage || sorun.length) {
      var ceza = katalogCeza(sorun);
      S.risk = clamp((car.damage ? damageScore(car) : 7) - ceza, 0, 10);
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
    if (car.parts.tavan) uyari.push('tavan');
    if (Object.keys(car.parts).length >= PARAM.cokParca) uyari.push('cok-parca');
    if (m && m.gun != null && !m.guncel) uyari.push('piyasa-eski');
    nc.celiski.forEach(function (c) { uyari.push('celiski:' + c); });

    var yuksek = agir || car.parts.tavan === 2 || uyari.indexOf('supheli-ucuz') >= 0 || sorun.some(function (r) { return r.siddet === 'high' && KAYNAK[r.kaynak_turu] >= .6; });
    var risk = yuksek ? 'yuksek' : (sorun.length || car.damage === 'degisen' || uyari.indexOf('tavan') >= 0 || uyari.indexOf('cok-parca') >= 0 || uyari.indexOf('km-dogrula') >= 0) ? 'orta' : (car.damage && rec.length) ? 'dusuk' : 'bilinmiyor';

    // Satın alma tavsiyesi puandan ayrıdır: iyi araç + aşırı fiyat = uygun değil.
    var tavsiye = 'yetersiz';
    if (agir) tavsiye = 'uzak-dur'; // puan çıkmasa da ağır hasar kararı bellidir
    else if (durum !== 'yetersiz') {
      if (S.fiyat != null && S.fiyat < 3) tavsiye = 'fiyat-yuksek';
      else if (yuksek || nc.celiski.length || ham < 5) tavsiye = 'dikkat';
      else tavsiye = r1(ham) >= 7.5 ? 'uygun' : 'incele';
    }
    var kimlik = ['engine', 'fuel', 'trans', 'km'].filter(function (k) { return car[k]; }).length / 4;
    var g = { kapsam: kaps, piyasa: m ? m.guven : 0, kimlik: Math.round(kimlik * 100), tutarlilik: nc.celiski.length ? 0 : 100 };
    var guven = Math.round(g.kapsam * .4 + g.piyasa * .3 + g.kimlik * .2 + g.tutarlilik * .1);
    return {
      surum: PARAM.surum, durum: durum, puan: durum === 'yetersiz' ? null : r1(ham), aracPuani: kF ? r1(tF / kF) : null, fiyatPuani: S.fiyat == null ? null : r1(S.fiyat),
      kirilim: bil, kapsam: kaps, guven: { yuzde: guven, seviye: guven >= 70 ? 'yuksek' : guven >= 45 ? 'orta' : 'dusuk', detay: g },
      risk: risk, tavsiye: tavsiye, uyari: uyari, eksik: nc.eksik,
      dusuren: bil.filter(function (b) { return b.puan != null && b.puan < 5; }).sort(function (a, b) { return b.agirlik * (10 - b.puan) - a.agirlik * (10 - a.puan); }).map(function (b) { return b.k; }),
      sorunlar: sorun.map(function (r) { return { id: r.id, baslik: r.baslik, aciklama: r.aciklama || '', baslik_en: r.baslik_en || '', aciklama_en: r.aciklama_en || '', siddet: r.siddet, durum: r.durum, kaynak: r.kaynak_adi, url: r.kaynak_url, tarih: r.guncelleme }; }),
      pazarlik: pazarlik(car, m), adil: adil(m)
    };
  }
  function aralik(ust, m) {
    var alt = m.est ? ust * .95 : Math.min(m.p25, ust * .97);
    return { alt: Math.round(alt / 1000) * 1000, ust: Math.round(ust / 1000) * 1000 };
  }

  /** İstenen fiyattan bağımsız uygun fiyat aralığı. */
  function adil(m) { return m && m.yeterli ? aralik(ref(m), m) : null; }
  function pazarlik(car, m) { return m && m.yeterli && car.price ? aralik(Math.min(car.price, ref(m)), m) : null; }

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
  /* ---- 6) Sürüm filtresi (OTO_SURUM). Durum: d.s = seçilenler, d.el = elle yazılanlar ---- */
  var ALAN = ['marka', 'seri', 'model', 'yil', 'vites', 'yakit', 'kasa', 'hacim', 'guc'];
  var LPG = 'LPG & benzin', BILMEM = '?';
  var GENEL = { vites: ['Düz', 'Otomatik'], yakit: ['Benzin', 'Dizel', 'Hibrit', 'Elektrik'], kasa: ['Hatchback/5', 'Sedan', 'Station wagon', 'SUV', 'MPV'] };
  function deger(r, a) { return a === 'hacim' ? String(r.hacim || 0) : r[a] == null ? '' : String(r[a]); }
  function tutar(r, a, d) {
    var x = d.s[a];
    if (!x || x === BILMEM || (d.el && d.el[a])) return true;
    if (a === 'yil') return +x >= r.y1 && +x <= (r.y2 || 9999);
    if (a === 'yakit' && x === LPG) return r.yakit === 'Benzin';
    if (a === 'kasa' && r.kasa_diger && r.kasa_diger.indexOf(x) >= 0) return true;
    return deger(r, a) === x;
  }
  /** Marka ya da seri elle yazıldıysa liste bu aracı tanımıyordur. */
  function listeDisi(d) { return !!(d.el && (d.el.marka || d.el.seri)); }
  function uyanlar(V, d, haric) {
    return listeDisi(d) ? [] : V.filter(function (r) { return ALAN.every(function (a) { return a === haric || tutar(r, a, d); }); });
  }
  function degerler(l, a, now) {
    var k = {}, son = new Date(now).getUTCFullYear();
    l.forEach(function (r) {
      if (a === 'yil') { for (var y = r.y1; y && y <= Math.min(r.y2 || son, son); y++) k[y] = 1; } else if (deger(r, a)) k[deger(r, a)] = 1;
      if (a === 'kasa') (r.kasa_diger || []).forEach(function (x) { k[x] = 1; });
    });
    k = Object.keys(k);
    if (a === 'yil') return k.sort(function (x, y) { return y - x; });
    if (a === 'hacim' || a === 'guc') return k.sort(function (x, y) { return x - y; });
    if (GENEL[a]) return k.sort(function (x, y) { return GENEL[a].indexOf(x) - GENEL[a].indexOf(y); });
    return k.sort(function (x, y) { return x.localeCompare(y, 'tr', { numeric: true }); });
  }
  /** Model listeden seçildiyse tek kalan değerler kendisi dolar (seri seçildiyse yalnız marka). Liste her sürümü içermediği için
   *  model seçilmeden hiçbir şey varsayılmaz. Benzinli araç sonradan LPG'li olabileceği için yakıt sorulur. */
  function otomatik(V, d, now) {
    var o = {}, l = uyanlar(V, d), var_ = function (a) { return d.s[a] && d.s[a] !== BILMEM && !(d.el && d.el[a]); };
    if (l.length) (var_('model') ? ALAN : var_('seri') ? ['marka'] : []).forEach(function (a) {
      if (d.s[a]) return;
      var v = degerler(l, a, now);
      if (v.length === 1 && !(a === 'yakit' && v[0] === 'Benzin')) o[a] = v[0];
    });
    return o;
  }
  /** [{ad, uygun}]: uygun olmayan da seçilebilir; seçilince çelişen eski seçim düşer (kilitlenme yok). */
  function secenekler(V, d, a, now) {
    var dar = { s: { marka: d.s.marka, seri: a === 'seri' ? '' : d.s.seri }, el: d.el };
    var hep = degerler(a === 'marka' ? V : uyanlar(V, dar), a, now), u = degerler(uyanlar(V, d, a), a, now);
    if (!hep.length && GENEL[a]) { hep = GENEL[a].slice(); u = hep.slice(); }
    if (a === 'marka' || (a === 'seri' && d.s.marka && d.s.marka !== BILMEM)) { // sürüm listesi dar; bilinen öbür marka/seri adları da seçilebilir
      var S = sozluk(V), var_ = hep.map(norm);
      hep = hep.concat((a === 'marka' ? Object.keys(S) : S[d.s.marka] || []).filter(function (x) { return var_.indexOf(norm(x)) < 0; }));
      if (a === 'marka') { hep.sort(function (x, y) { return x.localeCompare(y, 'tr'); }); u = hep; } else u = hep;
    }
    if (a === 'yakit' && hep.indexOf('Benzin') >= 0) { hep.push(LPG); if (u.indexOf('Benzin') >= 0) u.push(LPG); }
    var s = hep.map(function (x) { return { ad: x, uygun: u.indexOf(x) >= 0 }; });
    return a === 'model' ? s.filter(function (x) { return x.uygun; }).concat(s.filter(function (x) { return !x.uygun; })) : s;
  }
  /** Elle yazılan adın yazım hatasını düzeltir: tek ve belirgin en yakın ad varsa onu, yoksa '' döner. Rakamlı adlara ("208", "i20") dokunmaz. */
  function yakinAd(x, liste) {
    var w = norm(x), k = LAKAP[w] || w, iyi = 9, ad = '', cift = false;
    liste.some(function (q) { if (norm(q) === k) { ad = q; return true; } return false; });
    if (ad || /\d/.test(w) || w.length < 3) return ad;
    liste.forEach(function (q) {
      var enAz = 9;
      [norm(q)].concat(Object.keys(LAKAP).filter(function (l) { return LAKAP[l] === norm(q); })).forEach(function (n) {
        if (/\d/.test(n) || n.length < 4 || w[0] !== n[0]) return;
        var m = uzaklik(w, n); if (m <= (Math.max(w.length, n.length) >= 6 ? 2 : 1)) enAz = Math.min(enAz, m);
      });
      if (enAz < iyi) { iyi = enAz; ad = q; cift = false; } else if (enAz < 9 && enAz === iyi) cift = true;
    });
    return cift ? '' : ad;
  }
  function uzaklik(a, b) { // düzenleme uzaklığı
    var o = [], i, j; for (j = 0; j <= b.length; j++) o[j] = j;
    for (i = 1; i <= a.length; i++) {
      var y = [i]; for (j = 1; j <= b.length; j++) y[j] = Math.min(o[j] + 1, y[j - 1] + 1, o[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      o = y;
    }
    return o[b.length];
  }
  /** Seçimi uygular, yeni durumu döner. Aynı değere ikinci dokunuş ya da boş değer seçimi kaldırır. */
  function sec(V, d, a, x, elle) {
    var n = { s: {}, el: {} }, el = d.el || {}, sil = !x || (!elle && d.s[a] === x);
    if (!sil && x !== BILMEM && (a === 'marka' || a === 'seri')) { // ad sürüm listesinde varsa listedekini kullan, yoksa liste dışı say
      var r = V.filter(function (q) { return (a === 'marka' || !d.s.marka || d.s.marka === BILMEM || q.marka === d.s.marka) && norm(q[a]) === norm(x); })[0];
      if (!r && elle) { // "Volksvagen", "Gof": bilinen ada düzeltilir; listede varsa listedeki kayıt kullanılır
        var S = sozluk(V), y = yakinAd(x, a === 'marka' ? Object.keys(S) : S[d.s.marka] || []);
        if (y) { x = y; r = V.filter(function (q) { return (a === 'marka' || q.marka === d.s.marka) && q[a] === y; })[0]; }
      }
      elle = !r; if (r) x = r[a];
    }
    if (!sil) { n.s[a] = x; if (elle) n.el[a] = true; }
    ALAN.forEach(function (b) {
      if (b === a || !d.s[b]) return;
      // marka/seri değişince ona bağlı elle yazılmış seri/model geçersizdir
      if (!sil && d.s[a] !== x && (elle || el[b]) && ((a === 'marka' && (b === 'seri' || b === 'model')) || (a === 'seri' && b === 'model'))) return;
      var t = { s: Object.assign({}, n.s), el: Object.assign({}, n.el) };
      t.s[b] = d.s[b]; if (el[b]) t.el[b] = true;
      if (sil || listeDisi(t) || uyanlar(V, t).length || !V.length) n = t;
    });
    return n;
  }

  function kacSurum(V, d) {
    var k = {}; uyanlar(V, d).forEach(function (r) { k[r.marka + '|' + r.seri + '|' + r.model] = 1; });
    return Object.keys(k).length;
  }

  /* ---- 7) Motor adı ve araç nesnesi ---- */
  /** Uzunluğu değiştirmeden küçültür, Türkçe harfleri sadeleştirir (konumlar özgün metinle aynı kalır). */
  function fold(s) {
    var A = 'İIıçğöşüâîûéèêëáàÇĞÖŞÜÂÎÛÉ\u2019\u00b4`\u00a0\t', B = "iiicgosuaiueeeeaacgosuaiue\u0027\u0027\u0027  ";
    return String(s == null ? '' : s).replace(/[^!-HJ-~\n ]/g, function (c) { var i = A.indexOf(c); return i >= 0 ? B[i] : c; })
      .replace(/[A-Z]/g, function (c) { return c.toLowerCase(); });
  }
  // [ad, yakıt]: motor adı yakıtı da belirler; belirlemiyorsa boş
  var MOTOR = ('BlueHDi:D,e-HDi:D,HDi:D,PureTech:B,Blue dCi:D,dCi:D,TCe:B,SCe:B,E-Tech:,TFSI:B,eTSI:,TSI:B,TDI:D,FSI:B,MPI:B,CRDi:D,T-GDI:B,GDI:B,Multijet:D,T-Jet:B,E-Torq:B,FireFly:B,Fire:B,' +
    'EcoBoost:B,EcoBlue:D,TDCi:D,Ti-VCT:B,Duratec:B,CDTI:D,ECOTEC:B,D-4D:D,VVT-i:B,Valvematic:B,Hybrid:H,Hibrit:H,VTi:B,THP:B,JTD:D,DIG-T:B,i-VTEC:B,VTEC:B,i-DTEC:D,DTEC:D,CDI:D,SkyActiv-G:B,SkyActiv-D:D,CVVT:B,ECO-G:')
    .split(',').map(function (m) {
      m = m.split(':');
      return { ad: m[0], yakit: { D: 'Dizel', B: 'Benzin', H: 'Hibrit' }[m[1]] || '', re: new RegExp('(^|[^a-z0-9])' + fold(m[0]).replace(/[- ]/g, '[-. ]?') + '(?![a-z0-9])') };
    });
  function motorBul(t) { return MOTOR.filter(function (m) { return m.re.test(t); })[0] || null; }
  /** "1.2 PureTech Allure", 1199 -> { ad: '1.2 PureTech', donanim: 'Allure' } */
  function motorAdi(model, cc) {
    var k = String(model || ''), l = /(^|[^\d.,])(\d)[.,](\d{1,2})(?![\d.,])/.exec(k), hacim = l ? l[2] + '.' + l[3] : cc > 500 ? (Math.round(cc / 100) / 10).toFixed(1) : '', ad = '', y;
    if (l) k = k.slice(0, l.index + l[1].length) + k.slice(l.index + l[0].length);
    var m = motorBul(fold(k));
    if (m) { y = m.re.exec(fold(k)); ad = m.ad; k = k.slice(0, y.index) + ' ' + k.slice(y.index + y[0].length); }
    else if (!l && (y = /^\s*([a-z]{0,3} ?\d{2,3} ?[a-z]{0,2})(?![a-z0-9])/i.exec(k))) { ad = y[1].trim(); k = k.slice(y[0].length); } // 320i, C 180
    return { ad: [hacim, ad].filter(Boolean).join(' '), donanim: k.replace(/\s+/g, ' ').trim().replace(/^i(?=\s|$)\s*/, '') }; // "1.6i VTEC": i harfi donanım değil
  }
  var YAKIT_KOD = { Benzin: 'benzin', Dizel: 'dizel', Hibrit: 'hibrit', Elektrik: 'elektrik' }; YAKIT_KOD[LPG] = 'lpg';
  var VITES_KOD = { 'Düz': 'manuel', Otomatik: 'otomatik' };
  /** Ekrandaki seçimleri motorun ve sunucunun beklediği araç nesnesine çevirir. */
  function toCar(V, d, now) {
    var o = Object.assign(otomatik(V, d, now), d.s), g = function (a) { return o[a] && o[a] !== BILMEM ? o[a] : ''; };
    var m = motorAdi(g('model'), +g('hacim')), P = cleanParts(d.parts), rakam = function (x) { return String(x || '').replace(/\D/g, ''); };
    return {
      brand: g('marka'), model: g('seri') || g('model'), year: g('yil'), km: rakam(d.km), price: rakam(d.fiyat),
      engine: m.ad.slice(0, 40), trim: m.donanim.slice(0, 40), fuel: YAKIT_KOD[g('yakit')] || '', trans: VITES_KOD[g('vites')] || '',
      body: g('kasa'), cc: +g('hacim') || 0, hp: +g('guc') || 0, parts: P, damage: damageOf(P, d.heavy, d.clean)
    };
  }

  /* ---- 8) İlan metni ayrıştırıcı (cihazda, kural tabanlı; bulunamayan alan boş kalır) ---- */
  // Yalnızca ad tanımak içindir; sürüm dosyası yoksa ya da markayı içermiyorsa kullanılır.
  var ADLAR = 'Alfa Romeo:Giulietta,Giulia,Stelvio,Tonale,MiTo|Audi:A1,A3,A4,A5,A6,A7,A8,Q2,Q3,Q5,Q7,Q8,TT|BMW:1 Serisi,2 Serisi,3 Serisi,4 Serisi,5 Serisi,7 Serisi,X1,X3,X5,X6|BYD:Atto 3,Seal,Dolphin,Han|Chery:Tiggo 7 Pro,Tiggo 8 Pro,Omoda 5,Tiggo|Chevrolet:Cruze,Aveo,Lacetti,Captiva,Spark,Kalos|Citroen:C3 Aircross,C4 Cactus,C4 Picasso,C5 Aircross,C-Elysee,C1,C2,C3,C4,C5,Berlingo,Nemo|Cupra:Formentor,Leon,Born|Dacia:Sandero Stepway,Sandero,Duster,Logan,Lodgy,Dokker,Jogger,Spring|DS:DS 3,DS 4,DS 7|Fiat:Egea Cross,Egea,Linea,Punto,Grande Punto,Albea,Palio,Bravo,Doblo,Fiorino,500X,500L,500,Panda,Tipo,Siena,Tempra|Ford:Tourneo Courier,Tourneo Connect,Transit Connect,Focus,Fiesta,Mondeo,Kuga,Puma,C-Max,B-Max,EcoSport,Ranger|Honda:Civic,Accord,City,Jazz,CR-V,HR-V|Hyundai:Accent Blue,Accent Era,Accent,Elantra,Getz,i10,i20,i30,Tucson,ix35,Bayon,Kona,Santa Fe|Jeep:Renegade,Compass,Avenger,Cherokee|Kia:Ceed,Cerato,Picanto,Rio,Sportage,Stonic,Sorento,Niro,Xceed|Lada:Samara,Vega,Niva|Land Rover:Range Rover Evoque,Range Rover Sport,Range Rover,Discovery Sport,Discovery,Freelander|Mazda:CX-3,CX-5,3,6,2|Mercedes-Benz:A Serisi,B Serisi,C Serisi,E Serisi,S Serisi,CLA,CLS,GLA,GLB,GLC,GLE,Vito|MG:ZS,HS,EHS,MG4|Mini:Cooper,Countryman|Mitsubishi:Lancer,ASX,Outlander,L200,Colt,Space Star|Nissan:Qashqai,Juke,Micra,X-Trail,Note,Almera,Primera,Navara|Opel:Grandland X,Grandland,Crossland X,Crossland,Mokka X,Mokka,Astra,Corsa,Insignia,Vectra,Meriva,Zafira,Combo|Peugeot:2008,3008,5008,4008,106,107,206,207,208,301,306,307,308,406,407,408,508,Partner,Rifter,Bipper|Renault:Clio,Megane,Symbol,Fluence,Captur,Kadjar,Austral,Taliant,Laguna,Latitude,Kangoo,Koleos,Scenic,Talisman,Zoe,Express,Toros,Broadway|Seat:Ibiza,Leon,Toledo,Ateca,Arona,Cordoba,Altea|Skoda:Octavia,Fabia,Superb,Rapid,Kodiaq,Karoq,Kamiq,Scala,Roomster|Subaru:Forester,Impreza,XV,Outback|Suzuki:Swift,Vitara,SX4,Jimny,Baleno|Tesla:Model 3,Model Y,Model S,Model X|Tofaş:Şahin,Doğan,Kartal|Togg:T10X,T10F|Toyota:Corolla Cross,Corolla,Yaris Cross,Yaris,Auris,Avensis,C-HR,RAV4,Hilux,Verso,Camry,Proace City|Volkswagen:Golf,Polo,Passat Variant,Passat,Jetta,Tiguan,T-Roc,T-Cross,Taigo,Caddy,Touran,Scirocco,Bora,Arteon,Touareg,Transporter,Amarok|Volvo:S40,S60,S80,S90,V40,V60,XC40,XC60,XC90';
  var LAKAP = { vw: 'volkswagen', wolkswagen: 'volkswagen', mercedes: 'mercedes benz', reno: 'renault' };
  var SIRADAN = ['city', 'note', 'bravo', 'express', 'compass', 'tipo', 'born', 'seal', 'spring', 'puma', 'logan', 'spark', 'rapid', 'scala', 'dogan', 'sahin', 'kartal', 'partner', 'vega']; // markasız geçerse araç sayılmaz
  function sozluk(V) {
    var S = {};
    ADLAR.split('|').forEach(function (x) { x = x.split(':'); S[x[0]] = x[1].split(','); });
    V.forEach(function (r) {
      if (!S[r.marka]) { var k = Object.keys(S).filter(function (b) { return norm(b) === norm(r.marka); })[0]; S[r.marka] = k ? S[k] : []; if (k) delete S[k]; }
      var l = S[r.marka], i = l.map(norm).indexOf(norm(r.seri)); if (i < 0) l.push(r.seri); else l[i] = r.seri;
    });
    return S;
  }
  function hepsi(re, t) { var o = [], m; re = new RegExp(re, 'g'); while ((m = re.exec(t))) { o.push(m); if (!m[0]) re.lastIndex++; } return o; }
  var SAYI = '(?:\\d+(?:[.,]\\d+)?\\s*milyon(?:\\s*\\d{1,3}\\s*bin)?|\\d{1,3}(?:[.,]\\d)?\\s*bin|\\d{1,3}(?:[., ]\\d{3})+(?:[.,]\\d{2}(?!\\d))?|\\d+)';
  function kac(s) { // "1.050.000" | "1 050 000" | "850 bin" | "1,05 milyon" | "1 milyon 50 bin"
    var f = function (x) { return parseFloat(x.replace(',', '.')); }, m = /(\d+(?:[.,]\d+)?)\s*milyon(?:\s*(\d{1,3})\s*bin)?/.exec(s);
    if (m) return Math.round(f(m[1]) * 1e6) + (m[2] ? m[2] * 1000 : 0);
    m = /(\d{1,3}(?:[.,]\d)?)\s*bin/.exec(s); if (m) return Math.round(f(m[1]) * 1000);
    return +s.replace(/[.,]\d{2}$/, '').replace(/\D/g, '') || 0;
  }
  function yilBul(t, buYil, marka) {
    var y = function (x) { return +x >= 1970 && +x <= buYil + 1 ? String(x) : ''; }, m;
    if ((m = /(?:model yili|\byili?)\s*[:=-]?\s*((?:19|20)\d{2})\b/.exec(t)) && y(m[1])) return m[1];
    if ((m = /\b((?:19|20)\d{2})\s*(?:model|cikisli)/.exec(t)) && y(m[1])) return m[1];
    if ((m = /(?:^|\s)'?(\d{2})\s*model\b/.exec(t))) return y(+m[1] > buYil % 100 + 1 ? 1900 + +m[1] : 2000 + +m[1]);
    var l = hepsi("(^|[^\\d.,/:-])((?:19|20)\\d{2})(?![\\d/]|[.,-]\\d|\\s*(?:km|tl|cc|cm|hp|bg|adet|lira)|'(?:te|ta|de|da|ye|ya)\\b)", t).filter(function (x) {
      return y(x[2]) && !/(muayene|sigorta|kasko|vize|garanti|bakim|triger|lastik|degis\w*|ekspertiz)[^\n,.;]{0,24}$/.test(t.slice(0, x.index + 1));
    }).map(function (x) { return x[2]; });
    if (marka === 'Peugeot') { var i = l.indexOf('2008'); if (i >= 0) l.splice(i, 1); } // 2008 aynı zamanda seri adıdır
    return l[0] || '';
  }
  function kmBul(t) {
    var iyi = function (n) { return n >= 1000 && n < 1500000; };
    var m = new RegExp("(?:^|[^a-z0-9])(?:kilometresi|kilometre|km\\s*'?si|km)\\s*[:=-]?\\s*(" + SAYI + ')(?!\\s*(?:tl|lira|hp|cc))').exec(t);
    if (m && !/\d\s*(?:bin)?\s*$/.test(t.slice(0, m.index + 1)) && iyi(kac(m[1]))) return String(kac(m[1]));
    var l = hepsi('(^|[^\\d.,])(' + SAYI + ")\\s*(km|kilometre|'?(?:de|da)\\b)", t).filter(function (x) {
      return (x[3][0] === 'k' || /bin/.test(x[2])) && !/^\s*'?(?:de|da|te|ta|lik|sonra|once)?\s*(?:bakim|sonra|once|garanti|degis|yapil|litre|lt|yak)/.test(t.slice(x.index + x[0].length)) && !/(?:\bher|\bson)\s*$/.test(t.slice(0, x.index + 1));
    }).map(function (x) { return kac(x[2]); }).filter(iyi);
    return l.length ? String(Math.max.apply(null, l)) : '';
  }
  function fiyatBul(t) {
    var iyi = function (n) { return n >= 50000 && n < 1e8; }, m = new RegExp('(?:fiyati?|istenen|satis bedeli)\\s*[:=-]?\\s*(' + SAYI + ')(?!\\s*km)').exec(t);
    if (m && iyi(kac(m[1]))) return String(kac(m[1]));
    var MAS = '(?:tramer|hasar|masraf|bakim|sigorta|kasko|kapora|kredi|pesin|taksit)';
    var l = hepsi('(^|[^\\d.,])(' + SAYI + ')\\s*(tl|₺|lira)?(?![.,]?\\d|\\s*(?:km|hp|cc|cm))', t).filter(function (x) {
      var n = kac(x[2]), once = t.slice(0, x.index + 1).replace(/(?:tramer|hasar)[^\d\n;.]*?yok/g, ''), sonra = t.slice(x.index + x[0].length);
      if (!iyi(n) || (!x[3] && (!/\d[., ]\d|bin|milyon/.test(x[2]) || (n < 1e6 && !/bin/.test(x[2])) || /^\s*'?(?:de|da)\b/.test(sonra)))) return false;
      return !new RegExp(MAS + '[^\\d\\n;.,]{0,25}$').test(once) && !new RegExp('^\\s*(?:lik|luk)?\\s*' + MAS).test(sonra);
    });
    m = l.filter(function (x) { return x[3]; })[0] || l[0];
    return m ? String(kac(m[2])) : '';
  }

  // Token türleri: her düzenli ifade metinde ayrı ayrı bulunur, konuma göre sıralanır.
  var KP = '((?:iki|2|4|dort)\\s+)?(?:(sag|sol)\\s+)?(?:(on|arka)\\s+)?(?:(sag|sol)\\s+)?((?:iki|2|4|dort)\\s+)?(kapi|camurluk)(lar)?[a-z]{0,2}(?![a-z])';
  var P_RE = new RegExp([
    KP, // 1-7
    '(kaput|(?:(?:cam|acilir|panoramik) )?tavan|bagaj)[a-z]{0,2}(?: kapag[a-z]*)?(?![a-z])', // 8
    '((?:(?:on|arka)\\s+)?tampon[a-z]*|marspiyel|direk|podye|sasi|ayna|jant|far)(?![a-z])', // 9 şemada olmayan parça
    '(sag|sol)\\s+(?:taraf|yan)[a-z]?(?![a-z])', // 10
    '((?:lokal\\s+)?boyali|boyanmis|(?:(?:lokal|temizlik)\\s+)?boya(?:si)?)(?![a-z])', // 11
    '(degisen(?:li|i)?|degismis|degisti|degisik)(?![a-z])', // 12
    '(boyasiz|degisensiz|ori?jinal|hatasiz)(?![a-z])', // 13
    '(haric|disinda)(?![a-z])', // 14
    '(komple|tamami|her yeri)(?![a-z])', // 15
    '([.;!?](?!\\d)|\\n)', '(,)' // 16, 17
  ].join('|'), 'g');
  /** Parça adlarını yanındaki boya/değişen sözüne bağlar. Yeri belli olmayan parça işaretlenmez, "belirsiz" döner. */
  function parcaBul(t) {
    var P = {}, bek = [], bas = 0, on = 0, yanS = '', yerS = '', bagli = false, tum = false, haric = {}, belirsiz = false;
    var KOD = { onkapi: 'ka', arkakapi: 'kr', oncamurluk: 'cam', arkacamurluk: 'ar' };
    var yaz = function (l, v) { l.forEach(function (k) { if (k === '?') belirsiz = true; else if (k) P[k] = Math.max(P[k] || 0, v); }); };
    hepsi(P_RE, t).forEach(function (m) {
      var ks = null, ara = t.substr(m.index + m[0].length, 40);
      if (m[6]) {
        var yan = m[2] || m[4], yer = m[3], say = m[1] || m[5] || '', cok = !!(say || m[7]);
        if (bagli && !cok) { yan = yan || yanS; yer = yer || yerS; } // "sağ ön kapı ve çamurluk"
        yanS = yan; yerS = yer; ks = [];
        (yan ? [yan] : cok ? ['sol', 'sag'] : []).forEach(function (a) { (yer ? [yer] : /4|dort/.test(say) || (cok && yan) ? ['on', 'arka'] : []).forEach(function (b) { ks.push(a + '_' + KOD[b + m[6]]); }); });
        if (!ks.length) ks = ['?'];
      } else if (m[8]) ks = [/ /.test(m[8]) ? '' : m[8]];
      else if (m[9]) ks = [''];
      else if (m[10]) ks = ['cam', 'ka', 'kr', 'ar'].map(function (k) { return m[10] + '_' + k; });
      if (ks) { bagli = true; if (bas || on) yaz(ks, bas || on); else bek = bek.concat(ks); return; }
      bagli = false;
      if (m[11] || m[12]) {
        var v = m[12] ? 2 : 1;
        // "boya, değişen, tramer yok" sıralaması; "kaput boyalı, değişen yok" bununla karışmaz
        if (!bek.length && !/li$|nmis$/.test(m[0]) && /^\s*(?:(?:,|ve|\/|-|veya)?\s*(?:degisen|boya|tramer|hasar)\w*\s*){1,3}(?:kaydi?\s*)?(?:hic\s*)?(?:yok|bulunma)/.test(ara)) { bas = on = 0; return; }
        if (/^\s*(?:parca\w*\s*)?:?\s*(?:hic\s*)?(?:yok|bulunma|mevcut degil|degil|hayir|belirtilmemis|0\b)/.test(ara)) { bas = on = 0; bek = []; return; }
        if (tum) { yaz(PARCA.filter(function (k) { return !haric[k]; }), v); tum = false; bek = []; }
        else if (bek.length) { yaz(bek, v); bek = []; bas = on = 0; }
        else if (/^\s*(?:olan\s*)?(?:parca[a-z]*)?\s*[:=]|^\s*(?:olan\s*)?parcalar|^\s*\n\s*(?:sag|sol|kaput|tavan|bagaj)/.test(ara)) { bas = v; on = 0; } // başlık: ardından liste gelir
        else { bas = 0; on = /^\s*(?:olan\s*)?(?:sag|sol|on|arka|kaput|tavan|bagaj)\b/.test(ara) ? v : 0; }
      } else if (m[13]) { bek = []; bas = on = 0; }
      else if (m[14]) { bek.forEach(function (k) { haric[k] = 1; delete P[k]; }); bek = []; }
      else if (m[15]) tum = !bek.length;
      else if (m[16]) { bek = []; on = 0; tum = false; if (m[16] !== '\n') bas = 0; }
      else on = 0;
    });
    return { parts: P, belirsiz: belirsiz };
  }

  function parseListing(metin, V, now) {
    V = V || [];
    var ham = String(metin == null ? '' : metin).replace(/\r\n?/g, '\n').slice(0, 8000), t = fold(ham), buYil = new Date(now).getUTCFullYear(), m;
    var o = { s: {}, el: {}, km: '', fiyat: '', motor: '' }, n = ' ' + norm(ham) + ' ', S = sozluk(V), markalar = Object.keys(S);
    var et = function (ad) { return new RegExp('(?:^|\\n) *' + ad + ' *[:=]? *\\n? *([^\\n]+)').exec(t); }; // "Marka: X" ya da alt satırda X
    // Marka
    var b = '', iyi = 1e9, em = et('marka'), hedef = em ? ' ' + norm(em[1]) + ' ' : n;
    markalar.map(function (k) { return [norm(k), k]; }).concat(Object.keys(LAKAP).map(function (k) { return [k, markalar.filter(function (x) { return norm(x) === LAKAP[k]; })[0]]; })).forEach(function (k) {
      var i = hedef.indexOf(' ' + k[0] + ' '); if (k[0] === 'mini' && !em && !/ mini (cooper|countryman)/.test(n)) i = -1;
      if (i >= 0 && i < iyi && k[1]) { iyi = i; b = k[1]; }
    });
    // Seri: en uzun eşleşme ("Egea Cross" > "Egea"); sayısal adlar ("500", "208") fiyat/km sayılmaz
    var seriBul = function (mk) {
      var r = null;
      (S[mk] || []).forEach(function (x) {
        var w = norm(x), l = hepsi(' ' + w.replace(/\./g, '\\.') + '(?= )', n).filter(function (q) {
          var s = n.slice(q.index + q[0].length);
          return (w.length > 1 || n.slice(0, q.index).endsWith(' ' + norm(mk))) && !(/^\d+$/.test(w) && /^ (?:tl|km|bin|lira|hp|cc|model)\b/.test(s));
        });
        if (l.length && (!r || w.length > r.w.length || (w.length === r.w.length && l[0].index < r.i))) r = { ad: x, w: w, i: l[0].index };
      });
      return r;
    };
    var sr = null, sinif = '';
    if (b) sr = seriBul(b);
    else markalar.forEach(function (k) { var r = seriBul(k); if (r && r.w.length >= 4 && !/^\d+$/.test(r.w) && SIRADAN.indexOf(r.w) < 0 && (!sr || r.w.length > sr.w.length)) { sr = r; b = k; } });
    if (!sr && /^(bmw|mercedes)/.test(norm(b))) { // "320i", "3.20d", "C 180": sınıf adı seriyi verir
      m = norm(b) === 'bmw' ? /(?:^|[^\d.,])([1-8])[. ]?([1-5]\d)\s?((?:i|d|xi|xd|e|ed)\b)?(?![\d.]|\s*(?:km|tl|bin|hp|bg|cc))/.exec(t) : /\b([abces])\s?([1-4]\d0)\s?((?:d|cdi|e)\b)?/.exec(t);
      if (m) {
        sinif = (norm(b) === 'bmw' ? m[1] + m[2] : m[1].toUpperCase() + ' ' + m[2]) + (m[3] || '');
        sr = { ad: (S[b] || []).filter(function (x) { return norm(x).split(' ')[0] === m[1]; })[0] || m[1].toUpperCase() + ' Serisi' };
      }
    }
    // Etiketli ama sözlükte olmayan ad ("Marka: Ssangyong", "Seri: Korando") yazıldığı gibi alınır
    var es = et('seri'), yaz = function (x) { return ham.substr(x.index + x[0].length - x[1].length, x[1].length).trim().slice(0, 40); };
    if (!b && em && /[a-z]/.test(em[1])) b = yaz(em);
    if (b && !sr && es && /[a-z0-9]/.test(es[1])) sr = { ad: yaz(es) };
    // Mercedes "Seri: E / Model: 200 Kompressor": tek harfli sınıf "E Serisi", model "E 200 Kompressor" olur
    var harf = sr && es && norm(b).indexOf('mercedes') === 0 && /^[abcegsvx]$/.test(es[1].trim()) ? es[1].trim().toUpperCase() : '';
    if (harf) sr = { ad: (S[b] || []).filter(function (x) { return norm(x).split(' ')[0] === harf.toLowerCase(); })[0] || harf + ' Serisi' };
    if (b) o.s.marka = b; if (sr) o.s.seri = sr.ad;
    // Sayılar
    var y = yilBul(t, buYil, b); if (y) o.s.yil = y;
    o.km = kmBul(t); o.fiyat = fiyatBul(t);
    var aralikMi = function (x) { return /\d\s*(?:-|–|ile)\s*$/.test(t.slice(0, x.index + 1)); }; // "1301 - 1600 cm3" gibi aralık kesin değer değildir
    if (((m = /(?:^|[^\d.,])(\d{3,4}|\d[.,]\d{3})\s*(?:cc|cm)/.exec(t)) && !aralikMi(m)) || (m = /motor hacmi *[:=]? *(\d{3,4}|\d\.\d{3})(?! *[-–]|\d|\.\d| *cm| *cc)/.exec(t))) o.s.hacim = String(kac(m[1]));
    if (((m = /(?:^|[^\d.,])(\d{2,3})\s*(?:hp|bg|ps|beygir)(?![a-z])/.exec(t)) && !aralikMi(m)) || (m = /motor gucu *[:=]? *(\d{2,3})(?! *[-–]|\d| *hp)/.exec(t)) || (m = /(?:^|\s)(\d{2,3})\s?'?\s?l[iu]k\b/.exec(t))) if (m[1] >= 40 && m[1] <= 700) o.s.guc = m[1];
    // Vites ve yakıt: klima, cam, ayna gibi donanım sözleri önce ayıklanır
    var v = t.replace(/(?:otomatik|manuel)\s+(?:klima|cam|far|park|katla|bagaj|kapi|ayna|isik|silecek|el fren|karart|yanan|acil)\w*|klima *[:(]? *(?:otomatik|manuel)|elektrikli?\s+(?:cam|ayna|koltuk|bagaj|el fren|direksiyon|isit|katla|perde|kapi|arka|on )\w*/g, ' ');
    if ((m = /vites(?: tipi)? *[:=]? *\n? *(yari otomatik|otomatik|manuel|duz)/.exec(v))) o.s.vites = /oto/.test(m[1]) ? 'Otomatik' : 'Düz';
    else {
      var a1 = v.search(/otomatik|\b(?:dsg|edc|cvt|dct|eat ?[68]|s[- ]?tronic|x[- ]?tronic|steptronic|multitronic|powershift|tiptronic|triptonik|easytronic|dualogic)\b/), a2 = v.search(/manuel|duz vites/);
      if (a1 >= 0 && (a2 < 0 || a1 < a2)) o.s.vites = 'Otomatik'; else if (a2 >= 0) o.s.vites = 'Düz';
    }
    var mt = motorBul(t), lpg = /\blpg|\btuplu\b|\bgazli\b|\bbrc\b/.test(v) && !/lpg\s*(?:'?si\s*)?(?:yok|takilma|takili degil|gormemis|'?siz)|\btupsuz/.test(v);
    m = /yakit(?: (?:tipi|turu))? *[:=]? *\n? *([^\n]+)/.exec(v); var ys = m && /lpg|benzin|dizel|motorin|hibrit|hybrid|elektrik/.test(m[1]) ? m[1].slice(0, 24) : v;
    if (ys !== v ? /lpg/.test(ys) : lpg) o.s.yakit = LPG;
    else if ((m = /(hibrit|hybrid)|\b(dizel|motorin)|\b(benzin)|\b(elektrik)/.exec(ys))) o.s.yakit = m[1] ? 'Hibrit' : m[2] ? 'Dizel' : m[3] ? 'Benzin' : 'Elektrik';
    else if (mt && mt.yakit) o.s.yakit = mt.yakit;
    [['Sedan', /\bsedan\b/], ['Hatchback/5', /hatchback|\bhatch\b|\bhb\b/], ['Station wagon', /station|\bsw\b|sports? ?tourer|\bvariant\b|\bestate\b|\btouring\b/], ['SUV', /\bsuv\b|crossover/], ['MPV', /\bmpv\b/]].some(function (k) { if (k[1].test(t)) { o.s.kasa = k[0]; return true; } return false; });
    // Model: önce sürüm listesi, sonra "Model:" satırı, sonra yalnızca motor adı
    var lt = /(?:^|[^\d.,])(\d[.,]\d)(?![\d.,]|\s*(?:milyon|lt|litre|bin|puan))/.exec(t);
    o.motor = [lt ? lt[1].replace(',', '.') : '', mt ? mt.ad : ''].filter(Boolean).join(' ');
    var ay = V.filter(function (r) { return sr && r.marka === b && r.seri === sr.ad; }), en = null;
    ay.forEach(function (r) {
      var w = norm(r.model).split(' '); if (!w.every(function (x) { return n.indexOf(' ' + x + ' ') >= 0; })) return;
      var p = w.length * 10; ['yil', 'vites', 'yakit', 'hacim', 'guc'].forEach(function (a) { if (o.s[a] && tutar(r, a, { s: o.s })) p++; });
      if (!en || p > en.p) en = { p: p, ad: r.model };
    });
    m = /(?:^|\n) *model *[:=]? *\n? *(?!yil)([^\n]{2,40})/.exec(t);
    if (en) o.s.model = en.ad;
    else if (m && em && /[a-z]/.test(m[1])) { o.s.model = ham.substr(m.index + m[0].length - m[1].length, m[1].length).trim(); if (harf && /^\d/.test(o.s.model)) o.s.model = harf + ' ' + o.s.model; o.el.model = true; }
    else if (sinif || o.motor) { o.s.model = sinif || o.motor; o.el.model = true; }
    // Listede olmayan ya da listeyle çelişen değer, ilanda yazdığı gibi korunur
    if (V.length) {
      if (b && !V.some(function (r) { return r.marka === b; })) o.el.marka = true; else if (sr && !ay.length) o.el.seri = true;
      var top = { s: {}, el: {} };
      ALAN.forEach(function (a) { if (!o.s[a]) return; top.s[a] = o.s[a]; if (o.el[a] || (!listeDisi(top) && !uyanlar(V, top).length)) top.el[a] = o.el[a] = true; });
    }
    // Kaporta
    var kp = parcaBul(t), h = /(agir hasar\w*|\bpert\b)([^\n,.;]{0,40}(?:\n *(?:evet|hayir|yok|var)\b)?)/.exec(t);
    o.parts = cleanParts(kp.parts); o.belirsiz = kp.belirsiz;
    o.heavy = !!h && !/yok|hayir|degil|siz\b|bulunma/.test(h[1] + h[2]);
    o.clean = !o.heavy && !o.belirsiz && !Object.keys(o.parts).length &&
      /hatasiz[\s,/-]*boyasiz|boyasiz[\s\S]{0,25}(?:degisensiz|degisen(?:i)?\s*yok)|degisensiz[\s\S]{0,25}boyasiz|boya(?:si)?\s*(?:,|ve|\/|-|veya|ya da)?\s*(?:hic\s*)?degisen(?:i)?\s*(?:hic\s*)?(?:yok|bulunma)|degisen(?:i)?\s*(?:,|ve|\/|-|veya)?\s*boya(?:si)?\s*(?:hic\s*)?(?:yok|bulunma)|boya(?:si)? yok[\s\S]{0,15}degisen(?:i)? yok|(?:tamami|komple|her yeri|tum parcalar[ia]?)\s+ori?jinal(?! boya)/.test(t);
    return o;
  }

  return { PARAM: PARAM, PARCA: PARCA, ALAN: ALAN, LPG: LPG, BILMEM: BILMEM, damageOf: damageOf, otomatik: otomatik, secenekler: secenekler, sec: sec, kacSurum: kacSurum, motorAdi: motorAdi, toCar: toCar, parseListing: parseListing, normalizeCar: normalizeCar, marketStats: marketStats, marketFromSummary: marketFromSummary, validateRecord: validateRecord, matchCatalog: matchCatalog, evaluate: evaluate, checkAi: checkAi };
});
