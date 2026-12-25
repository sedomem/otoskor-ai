const test = require('node:test'), A = require('node:assert/strict');
const E = require('../otoskor-engine.js'), V = require('./surum-ornek.js'), NOW = Date.UTC(2026, 11, 25);
/* [metin, beklenen]. Beklenende olmayan alan "bulunmamalı" demektir (uydurma yok). parts: 1 boyalı, 2 değişen. */
const O = [
  ['2020 Peugeot 208 1.2 PureTech Allure, benzin, otomatik, 90.000 km, 1.050.000 TL. Sağ ön çamurluk değişen, sol arka kapı boyalı.',
    { marka: 'Peugeot', seri: '208', model: '1.2 PureTech Allure', yil: '2020', km: '90000', fiyat: '1050000', vites: 'Otomatik', yakit: 'Benzin', parts: { sag_cam: 2, sol_kr: 1 } }],
  ['Marka Renault\nSeri Clio\nModel 1.5 dCi Touch\nYıl 2016\nYakıt Dizel\nVites Manuel\nKM 145.000\nKasa Tipi Hatchback/5\nMotor Gücü 90 hp\nMotor Hacmi 1461 cc\nRenk Beyaz\nAğır Hasar Kayıtlı Hayır\nTakas Evet',
    { marka: 'Renault', seri: 'Clio', model: '1.5 dCi Touch', yil: '2016', km: '145000', vites: 'Düz', yakit: 'Dizel', kasa: 'Hatchback/5', hacim: '1461', guc: '90' }],
  ['SAHİBİNDEN TERTEMİZ FIAT EGEA 1.3 MULTIJET EASY\n2018 MODEL\n118.000 KM\nHATASIZ BOYASIZ DEĞİŞENSİZ\nTRAMER YOK\nFİYAT: 789.000 TL',
    { marka: 'Fiat', seri: 'Egea', model: '1.3 Multijet Easy', yil: '2018', km: '118000', fiyat: '789000', yakit: 'Dizel', clean: true }],
  ['Satılık 2015 VW Golf 1.6 TDI Comfortline DSG 165 bin km de, 1 milyon 150 bin TL son fiyat, kaput ve sağ ön çamurluk boyalı, değişen yok',
    { marka: 'Volkswagen', seri: 'Golf', model: '1.6 TDI Comfortline DSG', yil: '2015', km: '165000', fiyat: '1150000', vites: 'Otomatik', yakit: 'Dizel', parts: { kaput: 1, sag_cam: 1 } }],
  ['Clio 4 1.5 dci touch 2014 model 132bin km 645 bin tl 90lık motor manuel vites',
    { marka: 'Renault', seri: 'Clio', model: '1.5 dCi Touch', yil: '2014', km: '132000', fiyat: '645000', vites: 'Düz', yakit: 'Dizel', guc: '90' }],
  ['Egea 1.4 Fire Easy 2020, 68.500 km, benzin & lpg, prins tüp ruhsata işli. Fiyatı 735.000₺',
    { marka: 'Fiat', seri: 'Egea', model: '1.4 Fire Easy', yil: '2020', km: '68500', fiyat: '735000', yakit: E.LPG }],
  ['2008 Peugeot 2008 yok! 2021 model Peugeot 2008 1.2 PureTech otomatik 41.000 km 1.480.000 TL',
    { marka: 'Peugeot', seri: '2008', model: '1.2 PureTech', yil: '2021', km: '41000', fiyat: '1480000', vites: 'Otomatik', yakit: 'Benzin' }],
  ['Peugeot 2008 allure otomatik 55.000 km', { marka: 'Peugeot', seri: '2008', km: '55000', vites: 'Otomatik' }],
  ['Boyalı Parçalar\nSağ Arka Çamurluk\nKaput\nDeğişen Parçalar\nSol Ön Kapı\nFord Focus 2012',
    { marka: 'Ford', seri: 'Focus', yil: '2012', parts: { sag_ar: 1, kaput: 1, sol_ka: 2 } }],
  ['Değişen: sol ön çamurluk, kaput. Boyalı: sol ön kapı, sol arka kapı, sol arka çamurluk. Toyota Corolla 2017',
    { marka: 'Toyota', seri: 'Corolla', yil: '2017', parts: { sol_cam: 2, kaput: 2, sol_ka: 1, sol_kr: 1, sol_ar: 1 } }],
  ['Hyundai i20 2019 sağ ön kapı ve çamurluk boyalı, bagaj kapağı değişmiş, tavan orijinal',
    { marka: 'Hyundai', seri: 'i20', yil: '2019', parts: { sag_ka: 1, sag_cam: 1, bagaj: 2 } }],
  ['Opel Astra 1.6 CDTI 2016 tavan hariç komple boyalı. Ağır hasar kaydı yok. 210.000 km',
    { marka: 'Opel', seri: 'Astra', model: '1.6 CDTI', yil: '2016', km: '210000', yakit: 'Dizel', parts: { kaput: 1, bagaj: 1, sol_cam: 1, sag_cam: 1, sol_ka: 1, sag_ka: 1, sol_kr: 1, sag_kr: 1, sol_ar: 1, sag_ar: 1 } }],
  ['Honda Civic 1.6 i-VTEC 2013, ağır hasar kayıtlı, 620.000 TL, 175.000 km',
    { marka: 'Honda', seri: 'Civic', model: '1.6 i-VTEC', yil: '2013', km: '175000', fiyat: '620000', yakit: 'Benzin', heavy: true }],
  ['Skoda Octavia 1.6 TDI 2018 otomatik klima, elektrikli cam, manuel vites, 35.000 TL tramer kaydı var, 129.000 km, istenen 1.095.000 TL',
    { marka: 'Skoda', seri: 'Octavia', model: '1.6 TDI', yil: '2018', km: '129000', fiyat: '1095000', vites: 'Düz', yakit: 'Dizel' }],
  ['Kia Rio 2015 tramer 120.000 TL, 98.000 km', { marka: 'Kia', seri: 'Rio', yil: '2015', km: '98000' }],
  ['Renault Megane 2011 triger seti 150.000 km de değişti, 15.000 km sonra bakımı var, araç 182.000 km',
    { marka: 'Renault', seri: 'Megane', yil: '2011', km: '182000' }],
  ['BMW 3.20i M Sport 2016 model 112.000 km 2.350.000 TL sedan otomatik',
    { marka: 'BMW', seri: '3 Serisi', model: '320i', yil: '2016', km: '112000', fiyat: '2350000', vites: 'Otomatik', kasa: 'Sedan' }],
  ['Mercedes C 180 AMG 2017 dizel değil benzin 9G tiptronic 143.000 km', { marka: 'Mercedes-Benz', seri: 'C Serisi', model: 'C 180', yil: '2017', km: '143000', vites: 'Otomatik', yakit: null }],
  ['Fiat 500 1.2 2014 manuel 88.000 km', { marka: 'Fiat', seri: '500', model: '1.2', yil: '2014', km: '88000', vites: 'Düz' }],
  ['98 model Tofaş Şahin 1.6 lpgli 240.000 km 185.000 TL', { marka: 'Tofaş', seri: 'Şahin', model: '1.6', yil: '1998', km: '240000', fiyat: '185000', yakit: E.LPG }],
  ['Dacia Duster 1.5 Blue dCi 2020 4x4 suv dizel 115 hp muayene 2027 ye kadar 77.000 km', { marka: 'Dacia', seri: 'Duster', model: '1.5 Blue dCi', yil: '2020', km: '77000', yakit: 'Dizel', kasa: 'SUV', guc: '115' }],
  ['Marka: Toyota\nSeri: Yaris\nModel: 1.5 Hybrid Dream\nYıl: 2021\nYakıt Tipi: Hibrit\nVites Tipi: Otomatik\nKilometre: 38.250\nMotor Hacmi: 1301 - 1600 cm3\nMotor Gücü: 101 - 125 hp\nFiyat: 1.420.000 TL\nBoya-değişen: Belirtilmemiş',
    { marka: 'Toyota', seri: 'Yaris', model: '1.5 Hybrid Dream', yil: '2021', km: '38250', fiyat: '1420000', vites: 'Otomatik', yakit: 'Hibrit' }],
  ['Nissan Qashqai 2018 iki ön kapı boyalı, 4 kapı değil. lokal boyalı sol arka çamurluk', { marka: 'Nissan', seri: 'Qashqai', yil: '2018', parts: { sol_ka: 1, sag_ka: 1, sol_ar: 1 } }],
  ['Citroen C3 2019 kapıda boya var, motor kaputu değişen', { marka: 'Citroen', seri: 'C3', yil: '2019', parts: { kaput: 2 }, belirsiz: true }],
  ['Audi A3 1.5 TFSI S tronic 2019 boya değişen yok, 1,89 milyon', { marka: 'Audi', seri: 'A3', model: '1.5 TFSI', yil: '2019', fiyat: '1890000', vites: 'Otomatik', yakit: 'Benzin', clean: true }],
  ['Seat Leon 1.2 TSI 2014 sağ taraf komple boyalı ön tampon değişen lpg yok 1197 cc 105 hp', { marka: 'Seat', seri: 'Leon', model: '1.2 TSI', yil: '2014', yakit: 'Benzin', hacim: '1197', guc: '105', parts: { sag_cam: 1, sag_ka: 1, sag_kr: 1, sag_ar: 1 } }],
  ['Peugeot e-208 GT 2021 tam elektrikli 29.000 km 1 350 000 TL', { marka: 'Peugeot', seri: '208', model: 'e-208 GT', yil: '2021', km: '29000', fiyat: '1350000', yakit: 'Elektrik' }],
  ['Temiz aile aracı, masrafsız, arayın 0532 000 00 00', {}],
  ['Volvo XC40 1.5 T3 2020, 1.900.000 TL, km: 61.000, dizel değil', { marka: 'Volvo', seri: 'XC40', yil: '2020', km: '61000', fiyat: '1900000', model: null, yakit: null }],
  ['Renault Clio 1.0 TCe Joy 2021 x-tronic; Araçta boya ve değişen bulunmamaktadır. 52.000 km\'de. 965.000 TL',
    { marka: 'Renault', seri: 'Clio', model: '1.0 TCe Joy', yil: '2021', km: '52000', fiyat: '965000', vites: 'Otomatik', yakit: 'Benzin', clean: true }],
  ['Ford Fiesta 2017\r\nTavan boyalı\r\nPert kayıtlı\r\n54 bin km', { marka: 'Ford', seri: 'Fiesta', yil: '2017', km: '54000', parts: { tavan: 1 }, heavy: true }]
];
for (const [metin, b] of O) test('ilan: ' + metin.replace(/\s+/g, ' ').slice(0, 70), () => {
  const r = E.parseListing(metin, V, NOW);
  for (const k of E.ALAN) if (b[k] !== null) A.equal(r.s[k] || '', b[k] || '', k); // null: iki yoruma açık, denetlenmez
  A.equal(r.km, b.km || '', 'km'); A.equal(r.fiyat, b.fiyat || '', 'fiyat');
  A.deepEqual(r.parts, b.parts || {}, 'parts'); A.equal(r.heavy, !!b.heavy, 'heavy'); A.equal(r.clean, !!b.clean, 'clean'); A.equal(r.belirsiz, !!b.belirsiz, 'belirsiz');
});
test('sürüm dosyası olmadan da çalışır', () => {
  const r = E.parseListing(O[0][0], null, NOW);
  A.equal(r.s.marka, 'Peugeot'); A.equal(r.s.seri, '208'); A.equal(r.s.model, '1.2 PureTech'); A.equal(r.km, '90000');
});
test('boş, bozuk ve çok uzun metin hata vermez', () => { for (const x of ['', null, undefined, '\u0000', '((([', 'x'.repeat(50000), '1.'.repeat(4000), 'boyalı '.repeat(900), ('sağ ön '.repeat(1200))]) { const t = Date.now(); E.parseListing(x, V, NOW); A.ok(Date.now() - t < 1500); } });
test('sunucudan gelen ilan alanları ve ekran görüntüsü metni okunur', () => {
  let r = E.parseListing('Marka: Honda\nSeri: Civic\nModel: 1.6i VTEC Executive\nYıl: 2019\nKilometre: 105.000 km\nVites tipi: Otomatik\nYakıt tipi: Benzin\nKasa tipi: Sedan\nMotor hacmi: 1401 - 1600 cm3\nMotor gücü: 101 - 125 HP\nFiyat: 1559000 TL', V, NOW);
  A.deepEqual([r.s.marka, r.s.seri, r.s.model, r.s.yil, r.km, r.fiyat, r.s.vites, r.s.yakit, r.s.kasa], ['Honda', 'Civic', '1.6i VTEC Executive', '2019', '105000', '1559000', 'Otomatik', 'Benzin', 'Sedan']);
  const c = E.toCar(V, r, NOW); A.deepEqual([c.engine, c.trim], ['1.6 i-VTEC', 'Executive']);
  r = E.parseListing('Marka: SsangYong\nSeri: Korando\nModel: 2.0 D Premium\nYıl: 2013', V, NOW); A.deepEqual([r.s.marka, r.s.seri, r.s.yil], ['SsangYong', 'Korando', '2013']);
});

test('Mercedes ilanı: "Seri: E / Model: 200 Kompressor" E Serisi ve E 200 olarak okunur', () => {
  const r = E.parseListing('Marka: Mercedes - Benz\nSeri: E\nModel: 200 Kompressor Avantgarde\nYıl: 2001\nKilometre: 445.000 km\nVites tipi: Otomatik\nYakıt tipi: LPG & benzin\nFiyat: 645000 TL', V, NOW);
  A.equal(r.s.seri, 'E Serisi'); A.equal(r.s.model, 'E 200 Kompressor Avantgarde'); A.equal(r.s.yil, '2001'); A.equal(r.km, '445000'); A.equal(r.fiyat, '645000');
});

test('elle yazılan marka ve seride yazım hatası düzeltilir; tanınmayan ad olduğu gibi kalır', () => {
  const yaz = (m, s) => { let d = E.sec(V, { s: {}, el: {} }, 'marka', m, true); d = E.sec(V, d, 'seri', s, true); return d.s.marka + ' ' + d.s.seri; };
  A.equal(yaz('Volksvagen', 'Gof'), 'Volkswagen Golf'); A.equal(yaz('mersedes', 'C Serisi').split(' ')[0], 'Mercedes-Benz'); A.equal(yaz('hundai', 'tucsan'), 'Hyundai Tucson');
  A.equal(yaz('renolt', 'megan'), 'Renault Megane'); A.equal(yaz('vw', 'pasat'), 'Volkswagen Passat'); A.equal(yaz('peugeot', '205'), 'Peugeot 205'); A.equal(yaz('Zort', 'X9000'), 'Zort X9000');
  A.equal(yaz('Seat', 'Leon'), 'Seat Leon'); A.equal(yaz('Lancia', 'Ypsilon'), 'Lancia Ypsilon'); A.equal(yaz('Kia', 'Ray'), 'Kia Ray'); A.equal(yaz('Dacia', 'Solenza'), 'Dacia Solenza');
});
