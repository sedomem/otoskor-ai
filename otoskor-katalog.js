/* Kaynaklı araç kataloğu. KURAL: kaynağı açılıp okunmamış bilgi buraya girmez. Şema: OtoEngine.validateRecord
 * durum: dogrulandi (üretici/resmî belge) | kaynakli (yayın/uzman) | aday (gösterilmez) */
(function (root) {
  var K = [
    {
      id: 'psa-eb-kayis', tur: 'sorun', baslik: 'Triger kayışının erken yıpranması ve yağ basıncı sorunu',
      aciklama: 'Üretici, 1.0/1.2 PureTech motorlarda kayış kaynaklı yağ basıncı sorunu için desteği 10 yıl / 180.000 km’ye uzattı (atmosferik: Haziran 2012 – Haziran 2022, turbo: Nisan 2014 – Haziran 2022 üretimi). Bazı turbo motorlarda aşırı yağ tüketimi de belirtiliyor. Belgede Türkiye geçmiyor; yetkili servise sorulmalı.',
      siddet: 'high', kapsam: { marka: ['Peugeot', 'Citroen', 'DS', 'Opel'], motor: ['1.2 puretech', '1.0 puretech'], yil_min: 2012, yil_max: 2022 },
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
