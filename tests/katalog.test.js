const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path');
const KOK = path.join(__dirname, '..');
const E = require(path.join(KOK, 'otoskor-engine.js'));
const S = require('../otoskor-surum.js'), K = require('../otoskor-katalog.js');
const NOW = Date.UTC(2026, 11, 25), YASAK = /arabam|sahibinden|letgo|otomoto|gumtree|mobile\.de/i;
const es = (brand, model, engine, year) => E.matchCatalog(E.normalizeCar({ brand, model, engine, year }, NOW).car, K, NOW).map(r => r.id);
const var_ = (id, ...a) => A.ok(es(...a).includes(id), id + ' eşleşmeli: ' + a.join(' '));
const yok = (id, ...a) => A.ok(!es(...a).includes(id), id + ' eşleşmemeli: ' + a.join(' '));

test('sürüm: şema, yıl, hacim, güç, kaynak', () => {
  for (const r of S) {
    const m = JSON.stringify(r);
    for (const k of ['marka', 'seri', 'model', 'kasa']) A.ok(typeof r[k] === 'string' && r[k], m);
    A.ok(['Düz', 'Otomatik'].includes(r.vites), m); A.ok(['Benzin', 'Dizel', 'Hibrit', 'Elektrik'].includes(r.yakit), m);
    for (const k of [r.kasa, ...(r.kasa_diger || [])]) A.ok(['Hatchback/5', 'Sedan', 'Station wagon', 'SUV', 'MPV'].includes(k), m);
    A.ok(Number.isInteger(r.y1) && Number.isInteger(r.y2) && r.y1 >= 2000 && r.y1 <= r.y2 && r.y2 <= 2026, m);
    A.ok(Number.isInteger(r.hacim) && r.hacim >= 800 && r.hacim <= 3000, m); A.ok(Number.isInteger(r.guc) && r.guc >= 50 && r.guc <= 300, m);
    for (const u of [r.kaynak, r.kaynak2].filter(x => x !== undefined)) { A.match(u, /^https:\/\//, m); A.doesNotMatch(u, YASAK, m); }
    if (r.tuketim !== undefined) A.ok(r.tuketim > 2 && r.tuketim < 15, m);
    const l = /^(\d\.\d+)/.exec(r.model); if (l) A.ok(Math.abs(r.hacim / 1000 - Number(l[1])) <= 0.07, 'model adı ve hacim uyuşmuyor ' + m);
  }
});
test('sürüm: tekrar yok', () => { const k = S.map(r => [r.marka, r.seri, r.model, r.y1, r.y2, r.vites, r.yakit, r.kasa, r.hacim, r.guc].join('|')); A.equal(new Set(k).size, k.length); });
test('sürüm: motor adı ve yakıt çelişkisi yok', () => { for (const r of S) A.deepEqual(E.normalizeCar({ brand: r.marka, model: r.seri, engine: r.model, year: r.y1, fuel: r.yakit.toLowerCase() }, NOW).celiski, [], JSON.stringify(r)); });
test('katalog: şema, tekil kimlik, https, İngilizce, sayı', () => {
  A.equal(new Set(K.map(r => r.id)).size, K.length); A.ok(K.length - 2 >= 12 && K.length - 2 <= 30);
  for (const r of K) { A.deepEqual(E.validateRecord(r), [], r.id); A.doesNotMatch(r.kaynak_url, YASAK); A.ok(r.kapsam.yil_min <= r.kapsam.yil_max, r.id); A.notEqual(r.kaynak_turu, 'forum'); A.ok(!('puan' in r)); }
  for (const r of K.slice(2)) A.ok(r.baslik_en && r.aciklama_en && /yetkili servis/.test(r.aciklama), r.id);
});
test('ilk iki kayıt durur', () => { for (const id of ['psa-eb-kayis', 'vag-dq200-mekatronik']) A.ok(K.find(r => r.id === id)); });
test('eşleşme: olumlu', () => {
  var_('psa-eb-kayis', 'Peugeot', '208', '1.2 PureTech', 2020); var_('psa-eb-kayis', 'Peugeot', '208', '1.2 PureTech 1199 cm³ 100 hp', 2020);
  var_('psa-15bluehdi-zincir', 'Peugeot', '208', '1.5 BlueHDi', 2019); var_('psa-15bluehdi-zincir', 'Citroën', 'C4', '1.5 BlueHDi', 2021);
  var_('psa-15bluehdi-yakit-kacagi', 'Peugeot', '308', '1.5 BlueHDi', 2025); var_('opel-corsa-adblue', 'Opel', 'Corsa', '1.5 D', 2022);
  var_('ford-10-ecoboost-yag-pompasi', 'Ford', 'Focus', '1.0 EcoBoost', 2017); var_('ford-16-ecoboost-kapak', 'Ford', 'Fiesta', '1.6 EcoBoost', 2014);
  var_('ford-dps6-tcm', 'Ford', 'Focus', '1.6 Ti-VCT PowerShift', 2013); var_('honda-15-turbo-garanti', 'Honda', 'Civic', '1.5 VTEC Turbo', 2017);
  var_('honda-civic-direksiyon', 'Honda', 'Civic', '1.5 VTEC Turbo', 2023); var_('renault-12-tce-yag', 'Renault', 'Clio', '1.2 TCe', 2014);
  var_('renault-dacia-lpg-deposu', 'Dacia', 'Duster', '1.0 TCe ECO-G', 2023); var_('renault-clio4-arka-aks', 'Renault', 'Clio', '1.5 dCi', 2016);
  var_('vw-motor-kapagi-2022', 'Volkswagen', 'Passat', '1.5 TSI', 2021); var_('vw-hibrit-batarya-sigortasi', 'Volkswagen', 'Golf', '1.4 TSI eHybrid', 2021);
  var_('vag-dsg7-basinc-kaybi', 'Volkswagen', 'Golf', '1.6 TDI DSG 7', 2014); var_('vag-dsg-akumulator', 'Volkswagen', 'Golf', '1.6 TDI DSG 7', 2009);
});
test('eşleşme: olumsuz (yanlış motor, yıl, marka, şanzıman)', () => {
  A.deepEqual(es('Peugeot', '3008', '1.6 PureTech', 2020), []); yok('psa-eb-kayis', 'Peugeot', '208', '1.5 BlueHDi', 2020);
  yok('psa-15bluehdi-zincir', 'Peugeot', '208', '1.6 BlueHDi', 2018); yok('psa-15bluehdi-zincir', 'Peugeot', '208', '1.5 BlueHDi', 2024); yok('psa-15bluehdi-yakit-kacagi', 'Peugeot', '208', '1.5 BlueHDi', 2025);
  yok('opel-corsa-adblue', 'Opel', 'Corsa', '1.2 Turbo', 2022); yok('ford-10-ecoboost-yag-pompasi', 'Ford', 'Focus', '1.5 EcoBoost', 2017); yok('ford-10-ecoboost-yag-pompasi', 'Ford', 'Focus', '1.0 EcoBoost', 2019);
  yok('ford-16-ecoboost-kapak', 'Ford', 'Fiesta', '1.0 EcoBoost', 2014); yok('ford-dps6-tcm', 'Ford', 'Focus', '2.0 TDCi PowerShift', 2013); yok('ford-dps6-tcm', 'Ford', 'Focus', '1.6 Ti-VCT', 2013);
  yok('honda-15-turbo-garanti', 'Honda', 'Civic', '1.6', 2017); yok('honda-15-turbo-garanti', 'Honda', 'CR-V', '1.5 VTEC Turbo', 2018); yok('honda-civic-direksiyon', 'Honda', 'Civic', '1.6', 2019);
  yok('renault-12-tce-yag', 'Renault', 'Clio', '0.9 TCe', 2014); yok('renault-12-tce-yag', 'Renault', 'Clio', '1.2 16V', 2014); yok('renault-12-tce-yag', 'Renault', 'Megane', '1.3 TCe', 2016);
  yok('renault-dacia-lpg-deposu', 'Dacia', 'Duster', '1.0 TCe', 2023); yok('renault-clio4-arka-aks', 'Renault', 'Megane', '1.5 dCi', 2016);
  yok('vw-hibrit-batarya-sigortasi', 'Volkswagen', 'Golf', '1.5 TSI', 2021); yok('vag-dsg7-basinc-kaybi', 'Volkswagen', 'Golf', '1.6 TDI', 2014); yok('vag-dsg7-basinc-kaybi', 'Volkswagen', 'Passat', '2.0 TDI DSG 6', 2014);
});
test('7 ileri DSG sürüm satırı şanzıman kaydına bağlanır', () => { const r = S.find(x => x.seri === 'Golf' && x.model === '1.6 TDI DSG 7'); A.ok(r); var_('vag-dsg7-basinc-kaybi', r.marka, r.seri, r.model, 2014); });
test('sürüm satırları katalogla doğru motorda buluşur', () => {
  for (const r of S) for (let y = r.y1; y <= r.y2; y++) {
    const i = es(r.marka, r.seri, r.model + ' ' + r.hacim, y);
    if (i.includes('psa-eb-kayis')) A.equal(r.hacim, 1199); if (i.includes('psa-15bluehdi-zincir')) A.equal(r.hacim, 1499);
    if (i.includes('renault-12-tce-yag')) A.equal(r.hacim, 1197); if (i.includes('ford-10-ecoboost-yag-pompasi')) A.equal(r.hacim, 999);
  }
});
test('aynı şanzımanın birden çok kaydı puanı üst üste düşürmez', () => {
  const car = { brand: 'Volkswagen', model: 'Golf', engine: '1.6 TDI', trim: 'DSG 7', year: 2011, km: 150000, damage: 'yok', fuel: 'dizel', trans: 'otomatik', price: 700000 };
  const market = E.marketFromSummary({ count: 20, min: 6e5, max: 8e5, median: 7e5, asOf: NOW }, NOW), r = E.evaluate({ car, market, catalog: K, now: NOW }), risk = x => x.kirilim.find(k => k.k === 'risk').puan;
  A.ok(r.sorunlar.length >= 3); A.equal(risk(r), 7); A.ok(r.puan >= 5, String(r.puan));
  A.equal(risk(E.evaluate({ car, catalog: K.filter(x => x.id === 'vag-dsg7-basinc-kaybi'), now: NOW })), 7); // yalnız en ağırı
  const cok = Array.from({ length: 9 }, (_, i) => ({ ...K[0], id: 'x' + i })); // farklı sistemler: toplam tavanda durur
  A.equal(risk(E.evaluate({ car: { brand: 'Peugeot', model: '208', engine: '1.2 PureTech', year: 2020, damage: 'yok' }, catalog: cok, now: NOW })), 5);
});
