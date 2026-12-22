/* Kaynaklı araç kataloğu. KURAL: kaynağı açılıp okunmamış bilgi buraya girmez. Şema: OtoEngine.validateRecord
 * durum: dogrulandi (üretici/resmî belge) | kaynakli (yayın/uzman) | aday (gösterilmez) */
(function (root) {
  var K = [
    {
      id: 'psa-eb2-kayis-turbo', tur: 'sorun', baslik: 'Triger kayışının erken yıpranması ve aşırı yağ tüketimi',
      aciklama: 'Üretici, Şubat 2018 – Şubat 2023 üretimi 1.2 PureTech turbo (Euro 6.2 ve sonrası) motorlarda yağ basıncı / kayış sorunu için Avrupa’da kapsamı uzattı. Türkiye’de geçerliliği ayrıca yetkili servise sorulmalı.',
      siddet: 'high', kapsam: { marka: ['Peugeot', 'Citroen', 'DS', 'Opel'], motor: ['1.2 puretech', 'puretech'], yil_min: 2018, yil_max: 2023 },
      kaynak_turu: 'uretici', kaynak_adi: 'Citroën UK – PureTech bildirimi (2025)', kaynak_url: 'https://www.citroen.co.uk/content/dam/citroen/uk/b2c/maintain/Puretech-Message-V-2-2025.pdf',
      guncelleme: '2026-12-22', durum: 'dogrulandi'
    },
    {
      id: 'vag-dq200-mekatronik', tur: 'sorun', baslik: '7 ileri kuru kavramalı DSG (DQ200) şanzıman geri çağırması',
      aciklama: 'Haziran 2008 – Eylül 2011 üretimi DQ200 şanzımanlı araçlar Avustralya’da geri çağrıldı. Bu aracın kapsamda olup olmadığı şasi numarasıyla yetkili servisten doğrulanmalı.',
      siddet: 'medium', kapsam: { marka: ['Volkswagen'], sanziman: ['dq200', '7 ileri dsg', 'dsg 7'], yil_min: 2008, yil_max: 2011 },
      kaynak_turu: 'yayin', kaynak_adi: 'carsales.com.au', kaynak_url: 'https://www.carsales.com.au/editorial/details/volkswagen-australia-recalls-dsg-cars-37051',
      guncelleme: '2026-12-22', durum: 'kaynakli'
    }
  ];
  if (typeof module === 'object' && module.exports) module.exports = K; else root.OTO_KATALOG = K;
})(typeof self !== 'undefined' ? self : this);
