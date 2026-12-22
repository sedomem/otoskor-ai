/* Test GİRDİLERİ (doğrulanmış araç verisi DEĞİLDİR; uygulamada gösterilmez). Fiyat ve ilanlar sentetiktir. */
var M = `Toyota|Corolla|1.6|benzin|cvt;Toyota|Corolla|1.4 D-4D|dizel|manuel;Toyota|Corolla|1.8 Hybrid|hibrit|cvt;Toyota|Yaris|1.5|benzin|cvt;Toyota|C-HR|1.8 Hybrid|hibrit|cvt
Renault|Clio|1.5 dCi|dizel|manuel;Renault|Clio|1.0 TCe|benzin|cvt;Renault|Megane|1.5 dCi|dizel|cift-kavrama;Renault|Megane|1.3 TCe|benzin|cift-kavrama;Renault|Fluence|1.5 dCi|dizel|manuel;Renault|Zoe|R135|elektrik|otomatik
Fiat|Egea|1.3 Multijet|dizel|manuel;Fiat|Egea|1.4|benzin|manuel;Fiat|Egea|1.6 Multijet|dizel|cift-kavrama;Fiat|Linea|1.3 Multijet|dizel|manuel;Fiat|500|1.2|benzin|manuel
Volkswagen|Golf|1.6 TDI DSG 7|dizel|cift-kavrama;Volkswagen|Golf|1.4 TSI|benzin|manuel;Volkswagen|Passat|1.6 TDI|dizel|cift-kavrama;Volkswagen|Polo|1.0 TSI|benzin|cift-kavrama;Volkswagen|Jetta|1.4 TSI|benzin|cift-kavrama;Volkswagen|Tiguan|1.5 TSI|benzin|cift-kavrama
Ford|Focus|1.5 TDCi|dizel|otomatik;Ford|Focus|1.6|benzin|manuel;Ford|Fiesta|1.0 EcoBoost|benzin|manuel;Ford|Kuga|1.5 EcoBoost|benzin|otomatik
Opel|Astra|1.6 CDTI|dizel|manuel;Opel|Astra|1.4|benzin|otomatik;Opel|Corsa|1.2 PureTech|benzin|otomatik;Opel|Insignia|1.6 CDTI|dizel|otomatik
Peugeot|208|1.2 PureTech|benzin|otomatik;Peugeot|2008|1.2 PureTech|benzin|otomatik;Peugeot|3008|1.5 BlueHDi|dizel|otomatik;Peugeot|301|1.6 HDi|dizel|manuel
Citroen|C3|1.2 PureTech|benzin|manuel;Citroen|C4|1.5 BlueHDi|dizel|otomatik;Citroen|C-Elysee|1.6 HDi|dizel|manuel
Hyundai|i20|1.4 MPI|benzin|manuel;Hyundai|i20|1.0 T-GDI|benzin|cift-kavrama;Hyundai|Accent|1.6 CRDi|dizel|cift-kavrama;Hyundai|Tucson|1.6 CRDi|dizel|cift-kavrama;Hyundai|Kona|EV|elektrik|otomatik
Kia|Ceed|1.6 CRDi|dizel|cift-kavrama;Kia|Sportage|1.6 T-GDI|benzin|cift-kavrama;Kia|Rio|1.4 MPI|benzin|otomatik
Honda|Civic|1.6|benzin|cvt;Honda|Civic|1.5 VTEC Turbo|benzin|cvt;Honda|CR-V|1.6 i-DTEC|dizel|otomatik;Honda|Jazz|1.5 Hybrid|hibrit|cvt
Skoda|Octavia|1.6 TDI|dizel|cift-kavrama;Skoda|Superb|1.5 TSI|benzin|cift-kavrama;Seat|Leon|1.5 TSI|benzin|cift-kavrama;Seat|Ibiza|1.0|benzin|manuel
Dacia|Duster|1.5 dCi|dizel|manuel;Dacia|Sandero|1.0 TCe|benzin|cvt;Nissan|Qashqai|1.5 dCi|dizel|manuel;Nissan|Qashqai|1.3|benzin|cift-kavrama;Nissan|Micra|1.2|benzin|cvt
BMW|320i|1.6|benzin|otomatik;BMW|520d|2.0|dizel|otomatik;Mercedes|C 200 d|1.6|dizel|otomatik;Mercedes|A 180|1.3|benzin|cift-kavrama;Audi|A3|1.6 TDI|dizel|cift-kavrama;Audi|A4|2.0 TDI|dizel|cift-kavrama
Volvo|S60|1.6|dizel|otomatik;Mazda|3|1.5|benzin|otomatik;Suzuki|Vitara|1.4|benzin|otomatik;Mitsubishi|ASX|1.6|benzin|manuel;MG|ZS|EV|elektrik|otomatik;Tesla|Model Y||elektrik|otomatik;Togg|T10X||elektrik|otomatik;Chery|Tiggo 7|1.6|benzin|cift-kavrama`
  .split(/[;\n]/).map(function (l) { var p = l.split('|'); return { brand: p[0], model: p[1], engine: p[2], fuel: p[3], trans: p[4] }; });
var D = ['', 'yok', 'boya', 'degisen', 'agir'], out = [];
M.forEach(function (m, i) {
  [[2012 + i % 6, 210000 - i * 700], [2019 + i % 6, 95000 - i * 600]].forEach(function (y, j) {
    var base = 500000 + i * 21000 + j * 380000, L = [], n = [0, 3, 9, 24][(i + j) % 4];
    for (var k = 0; k < n; k++) L.push({ id: i + '-' + j + '-' + k, price: base * (0.88 + 0.24 * ((k * 7) % 11) / 10), km: y[1] + k * 900, year: y[0], gun: k % 40 });
    out.push(Object.assign({}, m, { year: y[0], km: y[1], price: Math.round(base * [0.9, 1, 1.12, 1.35, 0.6][(i + j) % 5]), damage: D[(i + j) % 5], ilan: L }));
  });
});
module.exports = out;
