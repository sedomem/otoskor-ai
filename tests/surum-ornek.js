/* Test GİRDİSİ: otoskor-surum.js biçiminde SAHTE sürüm listesi (araç bilgisi olarak kullanılmaz). */
const H = 'Hatchback/5', u = 'https://ornek.invalid/';
const s = (marka, seri, model, y1, y2, vites, yakit, kasa, hacim, guc, diger) => Object.assign({ marka, seri, model, y1, y2, vites, yakit, kasa, hacim, guc, kaynak: u }, diger ? { kasa_diger: diger } : {});
module.exports = [
  s('Peugeot', '208', '1.2 PureTech Active', 2020, 2022, 'Düz', 'Benzin', H, 1199, 75),
  s('Peugeot', '208', '1.2 PureTech Allure', 2020, 2022, 'Otomatik', 'Benzin', H, 1199, 100),
  s('Peugeot', '208', '1.2 PureTech GT', 2020, 2022, 'Otomatik', 'Benzin', H, 1199, 130),
  s('Peugeot', '208', '1.5 BlueHDi Active', 2020, 2022, 'Düz', 'Dizel', H, 1499, 100),
  s('Peugeot', '208', 'e-208 GT', 2020, 2022, 'Otomatik', 'Elektrik', H, 0, 136),
  s('Peugeot', '2008', '1.2 PureTech', 2020, 2023, 'Otomatik', 'Benzin', 'SUV', 1199, 130),
  s('Fiat', 'Egea', '1.3 Multijet Easy', 2015, 2022, 'Düz', 'Dizel', 'Sedan', 1248, 95),
  s('Fiat', 'Egea', '1.4 Fire Easy', 2015, 2026, 'Düz', 'Benzin', 'Sedan', 1368, 95, [H, 'Station wagon']),
  s('Renault', 'Clio', '1.0 TCe Joy', 2020, 2025, 'Otomatik', 'Benzin', H, 999, 90),
  s('Renault', 'Clio', '1.5 dCi Touch', 2012, 2020, 'Düz', 'Dizel', H, 1461, 90),
  s('Volkswagen', 'Golf', '1.6 TDI Comfortline DSG', 2013, 2019, 'Otomatik', 'Dizel', H, 1598, 115),
  s('Opel', 'Vectra', '1.6 Comfort', 2004, 2004, 'Düz', 'Benzin', H, 1598, 100)
];
