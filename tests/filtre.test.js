const test = require('node:test'), A = require('node:assert/strict');
const E = require('../otoskor-engine.js'), V = require('./surum-ornek.js'), NOW = Date.UTC(2026, 11, 25);
const bos = () => ({ s: {}, el: {} }), yap = (...l) => l.reduce((d, [a, x, elle]) => E.sec(V, d, a, x, elle), bos());
const adlar = (d, a) => E.secenekler(V, d, a, NOW).map(o => o.ad);
test('tek kalan değer kendisi dolar; benzin kendiliğinden dolmaz', () => {
  const o = E.otomatik(V, yap(['marka', 'Peugeot'], ['seri', '208'], ['model', '1.2 PureTech Allure']), NOW);
  A.deepEqual(o, { vites: 'Otomatik', kasa: 'Hatchback/5', hacim: '1199', guc: '100' });
  A.equal(E.otomatik(V, yap(['model', '1.5 BlueHDi Active']), NOW).yakit, 'Dizel');
  A.deepEqual(E.otomatik(V, bos(), NOW), {});
  A.deepEqual(E.otomatik(V, yap(['marka', 'Opel']), NOW), {}); // listede tek Opel var diye seri/model uydurulmaz
  A.deepEqual(E.otomatik(V, yap(['marka', 'Opel'], ['seri', 'Vectra'], ['model', '1.6', true]), NOW), {});
});
test('LPG & benzin yalnız benzinli araca seçenek olur, dizele olmaz', () => {
  A.ok(adlar(yap(['marka', 'Peugeot'], ['seri', '208']), 'yakit').includes(E.LPG));
  A.equal(E.secenekler(V, yap(['model', '1.5 BlueHDi Active']), 'yakit', NOW).find(o => o.ad === E.LPG).uygun, false);
  const d = yap(['marka', 'Fiat'], ['seri', 'Egea'], ['model', '1.4 Fire Easy'], ['yakit', E.LPG]);
  A.equal(E.kacSurum(V, d), 1); A.equal(E.toCar(V, d, NOW).fuel, 'lpg');
});
test('kilitlenme yok: uymayan seçenek seçilince çelişen eski seçim düşer', () => {
  let d = yap(['marka', 'Peugeot'], ['seri', '208'], ['model', '1.2 PureTech GT'], ['vites', 'Otomatik']);
  d = E.sec(V, d, 'yakit', 'Dizel');
  A.equal(d.s.yakit, 'Dizel'); A.equal(d.s.model, undefined); A.equal(d.s.marka, 'Peugeot'); A.ok(E.kacSurum(V, d) > 0);
});
test('5000 rastgele dokunuşta hiçbir zaman 0 sürüm kalmaz', () => {
  let d = bos(), t = 7; const r = n => (t = (t * 48271) % 2147483647) % n;
  for (let i = 0; i < 5000; i++) { const a = E.ALAN[r(9)], l = adlar(d, a).filter(x => !['marka', 'seri'].includes(a) || V.some(v => v[a] === x)); d = E.sec(V, d, a, r(6) ? l[r(l.length)] : E.BILMEM); A.ok(E.kacSurum(V, d) > 0, JSON.stringify(d)); }
});
test('aynı değere ikinci dokunuş kaldırır; kasa_diger de eşleşir', () => {
  A.deepEqual(E.sec(V, yap(['vites', 'Düz']), 'vites', 'Düz').s, {});
  A.equal(E.kacSurum(V, yap(['marka', 'Fiat'], ['kasa', 'Station wagon'])), 1);
});
test('listede olmayan araç elle yazılır; listedeki ad yazılırsa listeye bağlanır', () => {
  let d = yap(['marka', 'Lancia', true], ['seri', 'Ypsilon', true], ['yil', '2012', true], ['vites', 'Düz']);
  A.deepEqual([d.s.marka, d.s.seri, d.s.yil, d.s.vites], ['Lancia', 'Ypsilon', '2012', 'Düz']);
  A.deepEqual(adlar(d, 'yakit'), ['Benzin', 'Dizel', 'Hibrit', 'Elektrik', E.LPG]);
  const c = E.toCar(V, Object.assign(d, { km: '120.000', fiyat: '400.000 TL' }), NOW);
  A.deepEqual([c.brand, c.model, c.year, c.km, c.price, c.trans], ['Lancia', 'Ypsilon', '2012', '120000', '400000', 'manuel']);
  d = E.sec(V, bos(), 'marka', 'peugeot', true); A.equal(d.s.marka, 'Peugeot'); A.ok(!d.el.marka);
  d = E.sec(V, d, 'marka', 'Skoda'); A.ok(d.el.marka); A.ok(adlar(d, 'seri').includes('Octavia'));
  d = E.sec(V, E.sec(V, d, 'seri', 'Octavia'), 'marka', 'Fiat'); A.deepEqual(d.s, { marka: 'Fiat' });
});
test('sürüm dosyası boşken de seçim yapılabilir', () => {
  let d = E.sec([], bos(), 'marka', 'Renault'); d = E.sec([], d, 'seri', 'Clio'); d = E.sec([], d, 'model', '1.5 dCi', true); d = E.sec([], d, 'yakit', 'Dizel');
  const c = E.toCar([], d, NOW); A.deepEqual([c.brand, c.model, c.engine, c.fuel], ['Renault', 'Clio', '1.5 dCi', 'dizel']);
});
test('motora eşleme: hacim + motor adı ayrı, donanım ayrı; bilinmiyor boş gider', () => {
  A.deepEqual(E.motorAdi('1.2 PureTech Allure', 1199), { ad: '1.2 PureTech', donanim: 'Allure' });
  A.deepEqual(E.motorAdi('TCe EDC', 1332), { ad: '1.3 TCe', donanim: 'EDC' });
  A.deepEqual(E.motorAdi('320i M Sport', 1998), { ad: '2.0 320i', donanim: 'M Sport' });
  A.deepEqual(E.motorAdi('', 0), { ad: '', donanim: '' });
  const c = E.toCar(V, yap(['marka', 'Peugeot'], ['seri', '208'], ['model', '1.2 PureTech GT'], ['vites', E.BILMEM], ['yakit', E.BILMEM]), NOW);
  A.deepEqual([c.model, c.engine, c.trim, c.trans, c.fuel, c.cc, c.hp, c.damage], ['208', '1.2 PureTech', 'GT', '', '', 1199, 130, '']);
});

const on = Array.from({ length: 21 }, (_, i) => ({ id: 'a' + i, price: 900000 + i * 10000, ts: NOW }));
const ev = o => E.evaluate({ car: Object.assign({ brand: 'Fiat', model: 'Egea', year: 2019, km: 90000, price: 1000000, engine: '1.4 Fire', fuel: 'benzin', trans: 'manuel' }, o), market: E.marketStats(on, NOW), catalog: [], now: NOW });
test('kaporta şemasından en ağır durum türetilir; beyan yoksa bilinmiyor', () => {
  A.deepEqual([[{}], [{}, false, true], [{ kaput: 1 }], [{ kaput: 1, tavan: 2 }], [{ kaput: 1 }, true], [{ uydurma: 2, kaput: 7 }]].map(x => E.damageOf(...x)), ['', 'yok', 'boya', 'degisen', 'agir', '']);
  A.equal(ev({ parts: { kaput: 2 }, damage: 'yok' }).kirilim.find(k => k.k === 'risk').puan, 5);
});
test('parça eklendikçe ya da ağırlaştıkça puan artmaz', () => {
  let onceki = 99, p = {};
  for (const v of [1, 2]) for (const k of E.PARCA) { p = { ...p, [k]: v }; const r = ev({ parts: p }); A.ok(r.puan <= onceki, k + v); onceki = r.puan; }
  A.ok(ev({ parts: {}, damage: 'agir' }).puan <= onceki);
});
test('tek boya küçük, tavan ve çok parça uyarılı etki yapar', () => {
  const risk = p => ev({ parts: p }).kirilim.find(k => k.k === 'risk').puan;
  A.equal(risk({ sol_ka: 1 }), 7.5); A.equal(risk({ sol_ka: 1, sag_cam: 2 }), 4.5); A.ok(risk({ tavan: 1 }) < risk({ kaput: 1 }));
  A.ok(ev({ parts: { tavan: 2 } }).uyari.includes('tavan')); A.equal(ev({ parts: { tavan: 2 } }).risk, 'yuksek'); A.equal(ev({ parts: { tavan: 2 } }).tavsiye, 'dikkat');
  const cok = ev({ parts: { sol_ka: 1, sol_kr: 1, sag_ka: 1, sag_kr: 1 } }); A.ok(cok.uyari.includes('cok-parca')); A.equal(cok.risk, 'orta');
});
test('adil aralık istenen fiyattan bağımsızdır', () => { A.deepEqual(ev({ price: '' }).adil, ev({ price: 2e6 }).adil); A.equal(ev({ price: '' }).pazarlik, null); A.ok(ev({}).adil.alt < ev({}).adil.ust); });
test('katalog donanım adındaki şanzımana da bakar', () => {
  const k = [{ id: 'x', tur: 'sorun', baslik: 'b', siddet: 'low', kapsam: { marka: ['Volkswagen'], sanziman: ['dsg 7'] }, kaynak_turu: 'yayin', kaynak_adi: 'a', kaynak_url: 'https://a.b', guncelleme: '2026-01-01', durum: 'kaynakli' }];
  A.equal(E.evaluate({ car: { brand: 'Volkswagen', model: 'Golf', engine: '1.4 TSI', trim: 'DSG 7', year: 2010 }, catalog: k, now: NOW }).sorunlar.length, 1);
});
test('hüküm puanla uyumlu: 7,5 ve üstü iyi, 5-7,5 incele, ağır risk varsa iyi denmez', () => {
  const iyi = ev({ price: 900000, km: 60000, damage: 'yok' }); A.ok(iyi.puan >= 7.5); A.equal(iyi.tavsiye, 'uygun');
  const orta = ev({ price: 1100000, km: 120000, damage: 'yok' }); A.ok(orta.puan >= 5 && orta.puan < 7.5, String(orta.puan)); A.equal(orta.tavsiye, 'incele');
  const t = ev({ price: 850000, km: 50000, parts: { tavan: 2 } }); A.equal(t.risk, 'yuksek'); A.equal(t.tavsiye, 'dikkat');
  const d = ev({ price: 850000, km: 50000, parts: { kaput: 2 } }); A.equal(d.risk, 'orta'); A.equal(d.tavsiye, d.puan >= 7.5 ? 'uygun' : 'incele');
  A.equal(ev({ price: 850000, km: 50000, damage: 'agir' }).tavsiye, 'uzak-dur');
  for (let f = 800000; f < 1500000; f += 7000) { const r = ev({ price: f, damage: 'yok' }); if (r.tavsiye === 'uygun') A.ok(r.puan >= 7.5); if (r.puan >= 7.5) A.equal(r.tavsiye, 'uygun'); }
});
test('fiyatsız ağır hasarlı araç yetersiz değil, önerilmez', () => {
  const r = E.evaluate({ car: { brand: 'Fiat', model: 'Egea', year: 2019, damage: 'agir' }, now: NOW }); A.equal(r.puan, null); A.equal(r.tavsiye, 'uzak-dur');
});
