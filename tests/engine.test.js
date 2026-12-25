const test = require('node:test'), A = require('node:assert/strict');
const E = require('../otoskor-engine.js'), KAT = require('../otoskor-katalog.js'), V = require('./varyantlar.js');
const NOW = Date.UTC(2026, 11, 22), G = 86400000;
const L = (ps, gun = 5) => ps.map((p, i) => ({ id: 'a' + i, price: p, km: 80000 + i, year: 2019, ts: NOW - gun * G }));
const on = Array.from({ length: 21 }, (_, i) => 900000 + i * 10000); // medyan 1.000.000
const car = o => Object.assign({ brand: 'Toyota', model: 'Corolla', year: 2019, km: 100000, price: 1000000, engine: '1.6', fuel: 'benzin', trans: 'cvt', damage: 'yok' }, o);
const ev = (c, l, cat = []) => E.evaluate({ car: car(c), market: l ? E.marketStats(l, NOW) : null, catalog: cat, now: NOW });
const conv = v => E.marketStats(v.ilan.map(x => ({ ...x, ts: NOW - x.gun * G })), NOW);

test('100+ farklı varyant, 50 tekrar: puan birebir aynı', () => {
  A.ok(new Set(V.map(v => [v.brand, v.model, v.engine, v.trans, v.year].join())).size >= 100);
  for (const v of V) { const f = () => JSON.stringify(E.evaluate({ car: v, market: conv(v), catalog: KAT, now: NOW })), a = f(); for (let i = 0; i < 50; i++) A.equal(f(), a); }
});
test('ilan sırası puanı değiştirmez', () => A.deepEqual(ev({}, L(on)), ev({}, L(on).reverse())));
test('puanlar 0-10, güven 0-100 aralığında', () => { for (const v of V) { const r = E.evaluate({ car: v, market: conv(v), catalog: KAT, now: NOW }); if (r.puan != null) A.ok(r.puan >= 0 && r.puan <= 10); A.ok(r.guven.yuzde >= 0 && r.guven.yuzde <= 100); } });
test('fiyat arttıkça puan artmaz', () => { let p = 99; for (let f = 900000; f <= 1500000; f += 20000) { const x = ev({ price: f }, L(on)).puan; A.ok(x <= p); p = x; } });
test('km arttıkça puan artmaz', () => { let p = 99; for (let k = 40000; k <= 400000; k += 10000) { const x = ev({ km: k }, L(on)).puan; A.ok(x <= p); p = x; } });
test('fiyat yok / ilan yok: fiyat puanı uydurulmaz', () => { A.equal(ev({ price: '' }, L(on)).fiyatPuani, null); A.equal(ev({}, null).fiyatPuani, null); A.equal(ev({}, L([1e6, 1e6 + 1, 1e6 + 2])).fiyatPuani, null); });
test('hiç veri yoksa puan verilmez', () => { const r = E.evaluate({ car: { brand: 'X', model: 'Y', year: 2015 }, now: NOW }); A.equal(r.puan, null); A.equal(r.tavsiye, 'yetersiz'); });
test('60 günden eski ilanlar kullanılmaz', () => { const m = E.marketStats(L(on, 61), NOW); A.equal(m.n, 0); A.equal(m.yeterli, false); A.equal(E.marketFromSummary({ count: 20, min: 9e5, max: 11e5, median: 1e6, asOf: NOW - 90 * G }, NOW).yeterli, false); });
test('aykırı fiyat ve mükerrer ilan ayıklanır', () => { const l = L(on).concat([{ id: 'z', price: 9e6, ts: NOW }], L(on)); const m = E.marketStats(l, NOW); A.equal(m.median, 1000000); A.equal(m.aykiri, 1); A.equal(m.mukerrer, 21); });
test('bilinmeyen hasar hasarsız sayılmaz', () => { const u = ev({ damage: '' }, L(on)); A.ok(u.uyari.includes('hasar-bilinmiyor')); A.equal(u.kirilim.find(k => k.k === 'risk').puan, null); A.ok(u.guven.yuzde < ev({}, L(on)).guven.yuzde); A.notEqual(u.risk, 'dusuk'); });
test('ağır hasar ucuz fiyatla örtülmez', () => { const r = ev({ damage: 'agir', price: 850000 }, L(on)); A.ok(r.puan <= 3); A.equal(r.tavsiye, 'uzak-dur'); A.equal(r.risk, 'yuksek'); });
test('iyi araç + aşırı fiyat satın alma önerisi değildir', () => { const r = ev({ km: 60000, price: 1350000 }, L(on)); A.ok(r.aracPuani >= 7); A.equal(r.tavsiye, 'fiyat-yuksek'); });
test('şüpheli ucuz fiyat uyarılır, tam puan almaz', () => { const r = ev({ price: 600000 }, L(on)); A.ok(r.uyari.includes('supheli-ucuz')); A.ok(r.fiyatPuani <= 6); });
test('çelişkili motor/yakıt yakalanır', () => { A.ok(ev({ engine: '1.6 TDI', fuel: 'benzin' }, L(on)).uyari.includes('celiski:motor-yakit')); A.ok(ev({ engine: '', fuel: 'elektrik', trans: 'manuel' }, L(on)).uyari.includes('celiski:yakit-vites')); });
test('test varyantlarının hiçbiri yanlış çelişki üretmez', () => { for (const v of V) A.deepEqual(E.normalizeCar(v, NOW).celiski, [], JSON.stringify(v)); });
test('katalog kayıtları şemaya uyar', () => { for (const r of KAT) A.deepEqual(E.validateRecord(r), []); });
test('kaynaksız, forumdan "doğrulanmış" ve varyantsız kayıt reddedilir', () => { const b = KAT[0]; A.ok(E.validateRecord({ ...b, kaynak_url: '' }).length); A.ok(E.validateRecord({ ...b, kaynak_turu: 'forum' }).includes('dogrulama-kaynagi-zayif')); A.ok(E.validateRecord({ ...b, kapsam: { marka: ['Peugeot'] } }).includes('kapsam-varyant-belirsiz')); });
test('sorun yalnızca eşleşen motora gösterilir', () => { const f = (m, e, y) => E.matchCatalog(E.normalizeCar({ brand: 'Peugeot', model: m, engine: e, year: y }, NOW).car, KAT.filter(r => r.id === 'psa-eb-kayis'), NOW).length; A.equal(f('208', '1.2 PureTech', 2020), 1); A.equal(f('208', '1.5 BlueHDi', 2020), 0); A.equal(f('208', '', 2020), 0); A.equal(f('208', '1.2 PureTech', 2011), 0); A.equal(f('208', '1.2 PureTech', 2023), 0); A.equal(f('3008', '1.6 PureTech', 2020), 0); });
test('süresi geçmiş ve aday kayıt kullanılmaz', () => { const c = E.normalizeCar({ brand: 'Peugeot', model: '208', engine: '1.2 puretech', year: 2020 }, NOW).car; A.equal(E.matchCatalog(c, [{ ...KAT[0], gecerli_son: '2026-01-01' }], NOW).length, 0); A.equal(E.matchCatalog(c, [{ ...KAT[0], durum: 'aday' }], NOW).length, 0); });
test('yapay zekâ denetimi: boş, dayanaksız fiyat, kaynaksız sorun, yanlış yakıt', () => { A.equal(E.checkAi(null).ok, false); A.equal(E.checkAi('x').ok, false); const f = E.checkAi({ price_min: 5e5, negotiation: { offer_tl: 4e5 }, issues: [{ issue: 'x' }], specs: { fuel: 'Dizel', transmission: 'Manuel' }, ownership_annual: '50.000 TL' }, { car: { fuel: 'benzin', trans: 'cvt' } }).bayrak; for (const k of ['dayanaksiz-fiyat', 'kaynaksiz-sorun', 'yakit-celiski', 'vites-celiski', 'masraf-tahmini']) A.ok(f.includes(k), k); });
test('pazarlık aralığı istenen fiyatı aşmaz, veri yoksa üretilmez', () => { const p = ev({ price: 940000 }, L(on)).pazarlik; A.ok(p.alt <= p.ust && p.ust <= 940000); A.equal(ev({}, null).pazarlik, null); });
test('kilometreye göre tahmin varsa kıyas ona göre yapılır', () => { const o = { count: 20, min: 9e5, max: 11e5, median: 1e6, asOf: NOW }; const f = (est, km) => E.evaluate({ car: car({ km }), market: E.marketFromSummary({ ...o, est }, NOW), now: NOW }); A.ok(f(1080000, 40000).fiyatPuani > f(0, 40000).fiyatPuani); A.ok(f(930000, 200000).fiyatPuani < f(0, 200000).fiyatPuani); const p = f(930000, 200000).pazarlik; A.ok(p.ust <= 930000 && p.alt < p.ust); });
test('kullanıcı fiyat yazmasa da piyasa değeri kalır, puan uydurulmaz', () => { const r = E.evaluate({ car: car({ price: '' }), market: E.marketFromSummary({ count: 12, min: 9e5, max: 11e5, median: 1e6, asOf: NOW }, NOW), now: NOW }); A.equal(r.fiyatPuani, null); A.equal(r.pazarlik, null); });
