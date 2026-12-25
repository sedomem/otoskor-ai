/* Sürüm listesi. KURAL: her satırın hacim, güç, vites ve yılı açılıp okunmuş kaynaktan gelir; okunamayan satır yazılmaz.
 * guc: kaynaktaki PS (Türkiye'de ilan/ruhsat dilinde "hp/bg" denen değer). Kaynak yalnız hp verdiyse o değer (Corolla 1.6).
 * kasa: ilk kasa; kasa_diger: kuşakta sunulan öbür kasalar (kaynaklar motor-kasa eşleşmesini ayrı ayrı vermiyor).
 * kaynak2: eksik alanı (vites, hacim, güç ya da yıl) tamamlayan ikinci kaynak. tuketim: L/100 km (yalnız tek değer verildiyse).
 * Yıllar üretim/satış aralığıdır ve Türkiye dışını da kapsayabilir. */
(function (root) {
  var W = 'https://en.wikipedia.org/wiki/', D = 'https://de.wikipedia.org/wiki/';
  var L = [];
  // Bir kuşağın satırlarını ekler. r: [model, y1, y2, vites(D|O), yakıt, hacim, güç, tüketim?]
  function ekle(marka, seri, kasa, diger, kaynak, kaynak2, r) {
    r.forEach(function (x) {
      var o = { marka: marka, seri: seri, model: x[0], y1: x[1], y2: x[2], vites: x[3] === 'D' ? 'Düz' : 'Otomatik', yakit: x[4], kasa: kasa, hacim: x[5], guc: x[6], kaynak: kaynak };
      if (kaynak2) o.kaynak2 = kaynak2;
      if (diger.length) o.kasa_diger = diger;
      if (x[7]) o.tuketim = x[7];
      L.push(o);
    });
  }
  var B = 'Benzin', Z = 'Dizel', H = 'Hibrit', HB = 'Hatchback/5', SW = 'Station wagon', S = 'Sedan';

  ekle('Fiat', 'Egea', S, [HB, SW], W + 'Fiat_Tipo_(2015)', '', [
    ['1.4 Fire', 2015, 2026, 'D', B, 1368, 95], ['1.4 T-Jet', 2016, 2020, 'D', B, 1368, 120], ['1.6 E.torQ', 2016, 2020, 'O', B, 1598, 110],
    ['1.0 FireFly', 2021, 2026, 'D', B, 999, 100], ['1.5 Hybrid', 2022, 2026, 'O', H, 1468, 130], ['1.3 MultiJet', 2015, 2026, 'D', Z, 1248, 95]]);

  ekle('Renault', 'Clio', HB, [SW], W + 'Renault_Clio', D + 'Renault_Clio_IV', [
    ['1.2 TCe', 2013, 2020, 'O', B, 1197, 120], ['1.5 dCi', 2012, 2020, 'D', Z, 1461, 75], ['1.5 dCi', 2012, 2020, 'D', Z, 1461, 90]]);
  ekle('Renault', 'Clio', HB, [], W + 'Renault_Clio', '', [['1.0 TCe', 2020, 2025, 'O', B, 999, 91], ['1.0 TCe', 2020, 2020, 'O', B, 999, 101]]);
  ekle('Renault', 'Clio', HB, [], W + 'Renault_Clio', D + 'Renault_Clio_V', [['1.6 E-Tech Hybrid', 2020, 2025, 'O', H, 1598, 143]]);

  ekle('Renault', 'Megane', HB, [SW], W + 'Renault_M%C3%A9gane', D + 'Renault_M%C3%A9gane_III', [['1.6 CVT', 2008, 2016, 'O', B, 1598, 114]]);
  // Renault Türkiye broşürü (Mayıs 2023): yalnız 2023 yazılır.
  ekle('Renault', 'Megane', S, [], 'https://autocatalogarchive.com/wp-content/uploads/2023/06/Renault-Megane-Sedan-2023-TR.pdf', '', [
    ['1.3 TCe', 2023, 2023, 'D', B, 1332, 140, 5.9], ['1.3 TCe EDC', 2023, 2023, 'O', B, 1332, 140], ['1.5 Blue dCi EDC', 2023, 2023, 'O', Z, 1461, 115]]);

  ekle('Renault', 'Fluence', S, [], D + 'Renault_Fluence_Z.E.', '', [
    ['1.6 16V', 2010, 2016, 'D', B, 1598, 110], ['1.6 16V CVT', 2010, 2016, 'O', B, 1598, 115],
    ['1.5 dCi', 2010, 2016, 'D', Z, 1461, 90], ['1.5 dCi', 2010, 2012, 'D', Z, 1461, 106], ['1.5 dCi EDC', 2010, 2016, 'O', Z, 1461, 110]]);

  // Hacim/güç/yıl: Volkswagen Newsroom; vites: Wikipedia
  ekle('Volkswagen', 'Golf', HB, [SW], 'https://www.volkswagen-newsroom.com/en/engine-versions-golf-7-profile-20040', W + 'Volkswagen_Golf_Mk7', [
    ['1.2 TSI', 2013, 2015, 'D', B, 1197, 85], ['1.2 TSI', 2013, 2015, 'D', B, 1197, 105], ['1.2 TSI DSG 7', 2013, 2015, 'O', B, 1197, 105],
    ['1.4 TSI', 2013, 2014, 'D', B, 1395, 122], ['1.4 TSI DSG 7', 2013, 2014, 'O', B, 1395, 122], ['1.4 TSI ACT', 2013, 2016, 'D', B, 1395, 140], ['1.4 TSI ACT DSG 7', 2013, 2016, 'O', B, 1395, 140],
    ['1.0 TSI', 2017, 2019, 'D', B, 999, 115], ['1.0 TSI DSG 7', 2017, 2019, 'O', B, 999, 115], ['1.5 TSI', 2017, 2019, 'D', B, 1498, 150], ['1.5 TSI DSG 7', 2017, 2019, 'O', B, 1498, 150],
    ['1.6 TDI', 2013, 2015, 'D', Z, 1598, 90], ['1.6 TDI DSG 7', 2013, 2015, 'O', Z, 1598, 90], ['1.6 TDI', 2013, 2014, 'D', Z, 1598, 105], ['1.6 TDI DSG 7', 2013, 2014, 'O', Z, 1598, 105],
    ['1.6 TDI', 2015, 2016, 'D', Z, 1598, 110], ['1.6 TDI', 2017, 2019, 'D', Z, 1598, 115], ['1.6 TDI DSG 7', 2017, 2019, 'O', Z, 1598, 115],
    ['2.0 TDI', 2013, 2019, 'D', Z, 1968, 150], ['2.0 TDI DSG', 2013, 2019, 'O', Z, 1968, 150]]);

  ekle('Volkswagen', 'Passat', S, [SW], W + 'Volkswagen_Passat_(B8)', D + 'VW_Passat_B8', [['1.6 TDI DSG 7', 2017, 2023, 'O', Z, 1598, 120]]);

  ekle('Opel', 'Astra', HB, [S, SW], W + 'Opel_Astra', D + 'Astra_J', [
    ['1.4', 2009, 2013, 'D', B, 1398, 87], ['1.4', 2009, 2013, 'D', B, 1398, 100], ['1.6', 2009, 2018, 'D', B, 1598, 115],
    ['1.4 Turbo', 2009, 2018, 'D', B, 1364, 120], ['1.4 Turbo', 2009, 2018, 'D', B, 1364, 140], ['1.3 CDTI', 2009, 2014, 'D', Z, 1248, 95],
    ['1.6 CDTI', 2014, 2018, 'D', Z, 1598, 110], ['1.6 CDTI', 2014, 2018, 'D', Z, 1598, 136],
    ['1.7 CDTI', 2009, 2014, 'D', Z, 1686, 110], ['1.7 CDTI', 2009, 2011, 'D', Z, 1686, 125], ['1.7 CDTI', 2011, 2014, 'D', Z, 1686, 130]]);
  ekle('Opel', 'Astra', HB, [SW], W + 'Opel_Astra', '', [['1.0 Turbo Easytronic', 2015, 2019, 'O', B, 999, 105], ['1.4 Turbo CVT', 2019, 2021, 'O', B, 1342, 145]]);

  ekle('Opel', 'Corsa', HB, [], W + 'Opel_Corsa', D + 'Opel_Corsa_D', [
    ['1.2', 2006, 2009, 'D', B, 1229, 80], ['1.2 Easytronic', 2006, 2009, 'O', B, 1229, 80], ['1.4', 2006, 2009, 'D', B, 1364, 90], ['1.4', 2006, 2009, 'O', B, 1364, 90],
    ['1.3 CDTI', 2006, 2014, 'D', Z, 1248, 75], ['1.3 CDTI', 2006, 2009, 'D', Z, 1248, 90], ['1.3 CDTI Easytronic', 2006, 2009, 'O', Z, 1248, 90]]);
  ekle('Opel', 'Corsa', HB, [], W + 'Opel_Corsa', '', [['1.2', 2019, 2024, 'D', B, 1199, 75], ['1.2 Turbo', 2019, 2026, 'D', B, 1199, 100], ['1.2 Turbo', 2020, 2026, 'O', B, 1199, 100]]);

  ekle('Ford', 'Focus', HB, [S, SW], W + 'Ford_Focus_(third_generation)', W + 'Ford_Sigma_engine', [
    ['1.6 Ti-VCT', 2011, 2018, 'D', B, 1596, 105], ['1.6 Ti-VCT', 2011, 2018, 'D', B, 1596, 125], ['1.6 Ti-VCT', 2011, 2018, 'O', B, 1596, 125]]);
  ekle('Ford', 'Focus', HB, [S, SW], W + 'Ford_Focus_(third_generation)', W + 'Ford_EcoBoost_engine', [
    ['1.0 EcoBoost', 2012, 2018, 'D', B, 999, 100], ['1.0 EcoBoost', 2012, 2018, 'D', B, 999, 125]]);

  ekle('Toyota', 'Corolla', S, [], W + 'Toyota_Corolla_(E170)', W + 'Toyota_ZR_engine', [['1.6 Valvematic', 2013, 2019, 'D', B, 1598, 132], ['1.6 Valvematic CVT', 2013, 2019, 'O', B, 1598, 132]]);
  ekle('Toyota', 'Corolla', S, [HB, SW], W + 'Toyota_Corolla_(E210)', W + 'Toyota_ZR_engine', [['1.8 Hybrid', 2018, 2022, 'O', H, 1797, 122], ['1.8 Hybrid', 2023, 2026, 'O', H, 1797, 140]]);

  ekle('Peugeot', '208', HB, [], W + 'Peugeot_208', '', [
    ['1.2 VTi', 2012, 2015, 'D', B, 1199, 82], ['1.4 VTi', 2012, 2015, 'D', B, 1397, 95], ['1.6 VTi', 2012, 2015, 'D', B, 1598, 120],
    ['1.2 PureTech', 2015, 2019, 'D', B, 1199, 82], ['1.2 PureTech', 2015, 2019, 'O', B, 1199, 82], ['1.2 PureTech', 2015, 2019, 'D', B, 1199, 110], ['1.2 PureTech', 2015, 2019, 'O', B, 1199, 110],
    ['1.6 e-HDi', 2012, 2015, 'D', Z, 1560, 92], ['1.6 BlueHDi', 2015, 2018, 'D', Z, 1560, 75], ['1.6 BlueHDi', 2015, 2018, 'D', Z, 1560, 100], ['1.6 BlueHDi', 2015, 2018, 'D', Z, 1560, 120],
    ['1.5 BlueHDi', 2018, 2026, 'D', Z, 1499, 102],
    ['1.2 PureTech', 2019, 2026, 'D', B, 1199, 75], ['1.2 PureTech', 2019, 2026, 'D', B, 1199, 100], ['1.2 PureTech', 2019, 2026, 'O', B, 1199, 100], ['1.2 PureTech', 2019, 2026, 'O', B, 1199, 130]]);

  ekle('Hyundai', 'i20', HB, [], W + 'Hyundai_i20', W + 'Hyundai_Kappa_engine', [
    ['1.25 MPi', 2014, 2020, 'D', B, 1248, 75], ['1.25 MPi', 2014, 2020, 'D', B, 1248, 84], ['1.4 MPi', 2014, 2020, 'D', B, 1368, 100], ['1.4 MPi', 2014, 2020, 'O', B, 1368, 100],
    ['1.0 T-GDi', 2014, 2020, 'D', B, 998, 100], ['1.0 T-GDi', 2014, 2020, 'D', B, 998, 120],
    ['1.0 T-GDi', 2020, 2026, 'D', B, 998, 100], ['1.0 T-GDi DCT', 2020, 2026, 'O', B, 998, 100], ['1.4 MPi', 2020, 2026, 'D', B, 1368, 100], ['1.4 MPi', 2020, 2026, 'O', B, 1368, 100]]);

  ekle('Dacia', 'Duster', 'SUV', [], W + 'Dacia_Duster', '', [['1.3 TCe EDC', 2019, 2024, 'O', B, 1332, 150]]);

  if (typeof module === 'object' && module.exports) module.exports = L; else root.OTO_SURUM = L;
})(typeof self !== 'undefined' ? self : this);
