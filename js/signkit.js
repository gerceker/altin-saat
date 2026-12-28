/* Dükkânlar ve apartman levhaları: her dükkân adı şehirde yalnız bir kez kullanılır. Önce elle yazılmış liste dağıtılır, sonrası
   adlardan, kişi adlarından ve soyadlarından üretilir. Tabelalar mahalle parçası başına küçük bir atlasta çizilir. */
import { makeCanvas, asTexture } from './textures.js';

/* [ad, alt yazı, tür, tabela biçimi, zemin, yazı, yazı tipi, tente, tente rengi]
   biçim: kutu (boyalı pano), isik (aydınlık kutu), ahsap (ahşap üstüne yaldız), harf (duvara tek tek harf), ikili (simgeli)
   tente: cizgili, duz, sacak, yok */
export const SHOPS = [
  ['Çıtır Ev Fırını', 'taş fırın · 1978', 'firin', 'ahsap', '#4a2c18', '#f1cd7a', 'serif', 'cizgili', '#b4432f'],
  ['Şifa Eczanesi', 'Ecz. Aylin Şen', 'eczane', 'isik', '#f4f2ec', '#b3231f', 'duz', 'yok', ''],
  ['Berber Rıfat', 'saç · sakal', 'berber', 'kutu', '#1f3a5f', '#f3ead2', 'serif', 'yok', ''],
  ['Dalından Manav', 'günlük meyve sebze', 'manav', 'kutu', '#2f5d33', '#f5e9b8', 'kalin', 'cizgili', '#3d7a3f'],
  ['Komşu Bakkaliyesi', 'veresiye defteri açıktır', 'bakkal', 'isik', '#f2e3b0', '#8b2a1e', 'kalin', 'duz', '#a3372a'],
  ['Sayfa Arası', 'kitabevi', 'kitap', 'harf', '', '#2b3440', 'serif', 'sacak', '#2f3a48'],
  ['Pembe Köşk', 'pastanesi', 'pastane', 'kutu', '#c4677e', '#fff3ee', 'elyazi', 'cizgili', '#c4677e'],
  ['Mimoza Çiçekçilik', 'buket · çelenk · saksı', 'cicek', 'ikili', '#e2b62f', '#2f4a2a', 'elyazi', 'duz', '#557a3c'],
  ['Tatar Çibörek Evi', 'Eskişehir usulü, sıcak sıcak', 'ciborek', 'kutu', '#8a2d22', '#fbe6ae', 'kalin', 'cizgili', '#8a2d22'],
  ['Telve', 'kahve dükkânı', 'kahve', 'harf', '', '#4a2f1d', 'elyazi', 'duz', '#33261d'],
  ['Met Helvacısı Arif', 'şeker · helva', 'seker', 'ahsap', '#5a3318', '#f6d890', 'serif', 'cizgili', '#c08a2e'],
  ['Ak Taş Atölyesi', 'lületaşı el işi', 'luletasi', 'kutu', '#e8e2d4', '#4a4238', 'serif', 'yok', ''],
  ['İğne İplik', 'tuhafiye', 'tuhafiye', 'ikili', '#7a4a8a', '#3a2440', 'elyazi', 'duz', '#7a4a8a'],
  ['Demirkol Nalburiye', 'boya · hırdavat', 'nalbur', 'kutu', '#d0891f', '#20242a', 'kalin', 'sacak', '#4a4d52'],
  ['Yayla Et', 'kasap', 'kasap', 'isik', '#a8201c', '#fff6ec', 'kalin', 'duz', '#a8201c'],
  ['Porsuk Balık', 'taze ve temizlenmiş', 'balik', 'kutu', '#1d5a72', '#e9f4f6', 'duz', 'cizgili', '#1d5a72'],
  ['Çınaraltı', 'çay ocağı', 'cay', 'ahsap', '#35452c', '#ecd9a4', 'serif', 'duz', '#4a6238'],
  ['Kunduracı Sabri', 'ayakkabı tamiri', 'kundura', 'kutu', '#6b4a32', '#f0dfc0', 'serif', 'yok', ''],
  ['Mavi Kalem', 'kırtasiye · fotokopi', 'kirtasiye', 'isik', '#f4f6f8', '#1c4f9c', 'duz', 'duz', '#2a5ea8'],
  ['Has Börek Salonu', 'su böreği · kol böreği', 'borek', 'kutu', '#e6dcc0', '#7a3a14', 'kalin', 'cizgili', '#b86a24'],
  ['Anne Sofrası', 'ev yemekleri', 'lokanta', 'ikili', '#b4452c', '#4a241a', 'elyazi', 'duz', '#8f3522'],
  ['Küp Turşuları', 'sirkeli · salamura', 'tursu', 'ahsap', '#3f4a1f', '#e6e39a', 'serif', 'cizgili', '#6c7a2a'],
  ['Kar Tanesi', 'dondurma', 'dondurma', 'isik', '#dff1fa', '#1e6e9a', 'elyazi', 'cizgili', '#4aa8d0'],
  ['Berrak Optik', 'gözlük · lens', 'optik', 'harf', '', '#1c3f52', 'duz', 'yok', ''],
  ['Zaman Saat Evi', 'tamir ve satış', 'saat', 'ahsap', '#22262c', '#d9bd72', 'serif', 'sacak', '#22262c'],
  ['Anı Foto', 'stüdyo · vesikalık', 'foto', 'kutu', '#23272e', '#f4c84a', 'kalin', 'yok', ''],
  ['Topaç Oyuncak', 'her yaşa', 'oyuncak', 'isik', '#fbe04a', '#c2332b', 'kalin', 'cizgili', '#2c6fb0'],
  ['Pati Dükkânı', 'mama · aksesuar', 'pet', 'ikili', '#2c8a7c', '#14453e', 'kalin', 'duz', '#2c8a7c'],
  ['Nota Müzik Evi', 'saz · gitar · ders', 'muzik', 'harf', '', '#3a2a55', 'elyazi', 'sacak', '#3a2a55'],
  ['Pedal Bisiklet', 'satış · bakım', 'bisiklet', 'kutu', '#1f6b45', '#f2f5ee', 'kalin', 'yok', ''],
  ['Kavruk', 'kuruyemiş', 'kuruyemis', 'ahsap', '#54280f', '#f2b95c', 'kalin', 'cizgili', '#8a4a1a'],
  ['Kekik Baharat', 'aktar · doğal ürün', 'baharat', 'kutu', '#56613a', '#f2ecd2', 'serif', 'duz', '#66743f'],
  ['Billur Züccaciye', 'cam · porselen', 'zuccaciye', 'isik', '#eef3f5', '#26506e', 'serif', 'duz', '#3d6c8c'],
  ['İlmek', 'halı · kilim', 'hali', 'ahsap', '#5c1f1a', '#e9c98a', 'serif', 'yok', ''],
  ['Peynirci Dede', 'şarküteri', 'sarkuteri', 'kutu', '#f0e4c4', '#5a3a1a', 'serif', 'cizgili', '#c9962f'],
  ['Terzi Nermin', 'dikim · tadilat', 'terzi', 'harf', '', '#6a2436', 'elyazi', 'duz', '#6a2436'],
  ['Kilit Çilingir', '7/24 anahtar', 'cilingir', 'ikili', '#d23a2a', '#1d1f23', 'kalin', 'yok', ''],
  ['Bembeyaz', 'kuru temizleme · ütü', 'temizleme', 'isik', '#f7f9fb', '#2a7ab8', 'duz', 'sacak', '#2a7ab8'],
  ['Pamuk Yorgan', 'yorgan · yastık', 'yorgan', 'kutu', '#8fb0c4', '#1f2f3c', 'serif', 'yok', ''],
  ['Lale Kuaför', 'kadın saç tasarımı', 'kuafor', 'kutu', '#2b2430', '#eab7c8', 'elyazi', 'duz', '#53384c'],
  ['Eski Zaman', 'antika · plak', 'antika', 'ahsap', '#2e2014', '#c9a96a', 'serif', 'sacak', '#2e2014'],
  ['Çamur', 'seramik atölyesi', 'seramik', 'harf', '', '#8a4a2a', 'elyazi', 'duz', '#b0673c'],
  ['Ampul Elektrik', 'avize · tesisat', 'elektrik', 'isik', '#fff4c2', '#2a2e36', 'kalin', 'yok', ''],
  ['Hat İletişim', 'telefon · aksesuar', 'telefon', 'kutu', '#4a2a7a', '#f1ecfa', 'duz', 'yok', ''],
  ['Odun Ateşi Döner', 'yaprak · porsiyon', 'doner', 'kutu', '#241a14', '#f2a53a', 'kalin', 'cizgili', '#a8361c'],
  ['Köfteci Nuri', 'ızgara · piyaz', 'kofte', 'isik', '#f7ead0', '#9a2a18', 'serif', 'duz', '#7a2a1c'],
  ['Tül Gelinlik', 'özel dikim', 'gelinlik', 'harf', '', '#7a5a66', 'elyazi', 'yok', ''],
  ['Moda Mevsimi', 'giyim', 'giyim', 'kutu', '#e9e5df', '#2b2b2f', 'duz', 'duz', '#41444c'],
  ['Anahtar Emlak', 'kiralık · satılık', 'emlak', 'ikili', '#d6a324', '#23303f', 'kalin', 'yok', ''],
  ['Güvence Sigorta', 'kasko · konut', 'sigorta', 'isik', '#eef2ee', '#1f6b52', 'duz', 'yok', ''],
  ['Yeşil Vadi Kooperatifi', 'köy yumurtası · süt', 'manav', 'ahsap', '#28402a', '#cfe29a', 'serif', 'sacak', '#3a5a32'],
  ['Simitçi Hüsnü', 'susamlı, gevrek', 'firin', 'isik', '#f6d27a', '#6e2b10', 'elyazi', 'duz', '#c0701f'],
  ['Kırmızı Bisiklet Kafe', 'tost · limonata', 'kahve', 'kutu', '#b83a30', '#fdf1e6', 'elyazi', 'cizgili', '#b83a30'],
  ['Güllü Muhallebici', 'sütlaç · kazandibi', 'pastane', 'isik', '#fdf0f2', '#a33a5a', 'elyazi', 'duz', '#c4677e'],
  ['Renk Atölyesi', 'tuval · boya · fırça', 'kirtasiye', 'ikili', '#d0532f', '#5a2414', 'elyazi', 'yok', ''],
  ['Yumak Yün Evi', 'örgü malzemeleri', 'tuhafiye', 'kutu', '#f1e1d0', '#8a3a4a', 'elyazi', 'cizgili', '#a84a5a'],
  ['Mercan Akvaryum', 'balık · yem', 'pet', 'isik', '#d8f0f4', '#10607a', 'duz', 'yok', ''],
  ['Kristal Avize', 'aydınlatma', 'elektrik', 'ahsap', '#1f1c24', '#e6d6a0', 'serif', 'yok', ''],
  ['Uçurtma', 'bebek · çocuk giyim', 'giyim', 'harf', '', '#1f6a8a', 'elyazi', 'cizgili', '#4a98b8'],
  ['Altın Makas', 'erkek kuaförü', 'berber', 'ahsap', '#14281f', '#d9b45a', 'serif', 'yok', ''],
  ['Ağaç İşi', 'marangoz atölyesi', 'nalbur', 'ahsap', '#6b4a2a', '#f4e4bc', 'kalin', 'sacak', '#5a3d22'],
  ['Mandıra Sütevi', 'yoğurt · kaymak · bal', 'bakkal', 'isik', '#eef4fb', '#23508a', 'serif', 'cizgili', '#3a6aa8'],
  ['Gözleme Durağı', 'sacda, elde açma', 'borek', 'kutu', '#7a4a1c', '#ffeec2', 'kalin', 'duz', '#9a5a20'],
  ['Yorgun Kedi', 'kitap · kahve', 'kahve', 'harf', '', '#3f3a2a', 'elyazi', 'sacak', '#4a5a3a'],
  ['Sahaf Müzeyyen', 'ikinci el kitap', 'kitap', 'ahsap', '#3d2a1c', '#e3cd9a', 'serif', 'yok', ''],
];
export const APARTMENTS = ['Menekşe', 'Akasya', 'Çınar', 'Huzur', 'Papatya', 'Yasemin', 'Defne', 'Ihlamur', 'Erguvan', 'Manolya', 'Kardelen', 'Nergis', 'Zambak', 'Karanfil', 'Bahar', 'Ferah', 'Barış', 'Umut', 'Nilüfer', 'Sümbül', 'Ortanca', 'Fulya', 'Selvi', 'Başak', 'Güneş', 'Yıldız', 'Sevgi', 'Mutlu', 'Dostlar', 'Hanımeli', 'Gonca', 'Kumru', 'Leylak', 'Begonya', 'Kavak', 'Şirin', 'Armağan', 'Deniz', 'Kuğu', 'Ayçiçeği', 'Turna', 'Vişne', 'Badem', 'Mine', 'Esen', 'Doğa', 'Çiğdem', 'Serçe', 'Kiraz', 'Tomurcuk', 'Güvercin', 'Meltem', 'Poyraz', 'Lodos', 'Şafak', 'Seher'];

/* --- Üretilen dükkânlar --- */
const list = s => s.split(' ');
const WORDS = list('Çınar Ihlamur Akasya Menekşe Papatya Yasemin Defne Erguvan Zeytin Lale Gül Nergis Karanfil Kardelen Başak Güneş Yıldız Umut Bahar Ferah Dost Komşu Mahalle Köşe Meydan Çarşı Porsuk Odunpazarı Hamamyolu Yenibağlar Anadolu Rumeli Marmara Ege Vadi Tepe Pınar Kaynak Bereket Nazar Birlik Güven Huzur Neşe Altın Gümüş Mavi Yeşil Turuncu Beyaz Yaprak Çiçek Kiraz Vişne Badem Ceviz İncir Nar Ayva Ahenk Sefa Keyif Lezzet Şirin Tatlı Yuva Saray Konak Çeşme Pencere Sokak Durak İskele Liman Kervan Pusula Fener Kuzey Güney Doğu Batı Şafak Mehtap Ayışığı Turna Kumru Serçe Sülün Ceylan Poyraz Meltem Lodos Yayla Ova Bağ Bahçe Kır Orman Irmak Deniz Gökkuşağı Bulut');
const PEOPLE = list('Rıfat Nermin Sabri Arif Nuri Salim Hüsnü Müzeyyen Cemil Hatice Kemal Ayten Orhan Gülsüm Yaşar Leman Ferit Sevim Halil Nazlı Tahsin Münevver Necdet Şükran İlyas Perihan Hayri Semra Vedat Nurten Rıza Melahat Sadık Behiye Cevat İclal Mithat Fikriye Naci Suna Bekir Zehra Kadir Aysel Muzaffer Nebahat Şevket Emine Turgut Saadet Ragıp Fatma Osman Sultan Hamdi Hacer Recep Güler Selim Nurcan Ekrem Dilek Veli Songül İsmail Filiz Adnan Serpil');
const FAMILIES = list('Yılmaz Kaya Demir Şahin Çelik Aydın Öztürk Arslan Doğan Kılıç Çetin Kara Koç Kurt Özkan Şimşek Polat Korkmaz Tekin Bulut Aksoy Turan Güler Yavuz Uçar Ergin Sezer Kaplan Avcı Tan Tuna Soylu Öner Acar Işık Sönmez Durmaz Ünal Keskin Akın Bozkurt Erol Gündoğdu Karataş Oral Pekcan Sarı Tosun Uysal Yalçın');
/* tür: [sıklık, ada eklenen sonlar, kişiyle kalıplar ({K} ad, {S} soyad), alt yazılar] */
const KINDS = {
  firin: [5, 'Fırını|Ekmek Fırını|Unlu Mamulleri|Simit Evi', '{K} Usta Fırını|{S} Fırını', 'taş fırın · pide|sıcak ekmek|simit · poğaça'], eczane: [3, 'Eczanesi', '{S} Eczanesi', 'sağlıklı günler|nöbet listesi camda|medikal · dermokozmetik'],
  berber: [4, 'Berberi|Erkek Kuaförü', 'Berber {K}|{K} Usta', 'saç · sakal|damat tıraşı|sinekkaydı'], kuafor: [3, 'Kuaför|Güzellik Salonu', 'Kuaför {K}|{K} Güzellik', 'saç tasarımı|bakım · makyaj|randevulu'],
  manav: [5, 'Manavı|Meyve Sebze|Bostanı', 'Manav {K}|{S} Manav', 'günlük meyve sebze|bahçeden sofraya|pazar fiyatına'], bakkal: [7, 'Bakkaliyesi|Market|Gıda|Büfe', 'Bakkal {K}|{S} Gıda', 'veresiye defteri|ekmek · süt · gazete|mahallenizin bakkalı'],
  kitap: [1.5, 'Kitabevi|Sahaf', 'Sahaf {K}', 'kitap · dergi|yeni ve ikinci el|okuma köşesi'], pastane: [3, 'Pastanesi|Muhallebicisi|Tatlıcısı', '{K} Hanım Pastanesi|{S} Pastanesi', 'yaş pasta · kurabiye|sütlü tatlılar|sipariş alınır'],
  cicek: [2, 'Çiçekçilik|Çiçek Evi', '{K} Çiçekçilik', 'buket · saksı|çelenk · aranjman|adrese teslim'], terzi: [2, 'Dikim Evi|Terzihanesi', 'Terzi {K}', 'dikim · tadilat|perde dikilir|aynı gün teslim'],
  kundura: [1.5, 'Kundura|Ayakkabı', 'Kunduracı {K}', 'ayakkabı tamiri|boya · cila|deri işleri'], kirtasiye: [2.5, 'Kırtasiye|Fotokopi', '{S} Kırtasiye', 'fotokopi · çıktı|okul gereçleri|kitap · oyun'],
  tuhafiye: [2, 'Tuhafiye|Yün Evi', '{K} Tuhafiye', 'iplik · düğme|örgü malzemeleri|çeyizlik'], nalbur: [3, 'Nalburiye|Hırdavat|Boya Evi', '{S} Nalburiye|{K} Usta Hırdavat', 'boya · tesisat|anahtar kopyalanır|her şey bulunur'],
  kasap: [3, 'Et|Et Pazarı|Kasabı', 'Kasap {K}|{S} Et', 'günlük kesim|köfte · sucuk|dana · kuzu'], balik: [1, 'Balık|Balıkçılık', 'Balıkçı {K}', 'taze balık|ayıklanır, temizlenir|mevsim balığı'],
  cay: [4, 'Çay Ocağı|Kıraathanesi|Çay Bahçesi', '{K} Ağanın Yeri|{K} Baba Çay Ocağı', 'tavşan kanı çay|çay · oralet · tost|okey salonu'], kahve: [3, 'Kahve|Kahvecisi|Kafe', '{K} Kahve', 'közde Türk kahvesi|filtre · limonata|taze çekilmiş'],
  borek: [3, 'Börekçisi|Börek Salonu|Gözleme Evi', '{K} Abla Börekleri|{S} Börek', 'su böreği · kol böreği|elde açma|sabahtan beri sıcak'], ciborek: [2, 'Çibörek Evi|Çibörekçisi', '{K} Teyze Çibörek', 'Eskişehir usulü|sıcak sıcak|Tatar mutfağı'],
  lokanta: [4, 'Lokantası|Sofrası|Aşevi', '{K} Usta Lokantası|{S} Lokantası', 'ev yemekleri|sulu yemek · pilav|esnaf lokantası'], doner: [3, 'Döner|Dürüm Evi', 'Dönerci {K}', 'odun ateşinde|yaprak döner|porsiyon · dürüm'],
  kofte: [2, 'Köftecisi|Izgara', 'Köfteci {K}', 'ızgara · piyaz|porsiyon · ekmek arası|kasap köfte'], tursu: [1, 'Turşuları|Turşucusu', 'Turşucu {K}', 'sirkeli · salamura|şalgam · turşu suyu'],
  dondurma: [1.5, 'Dondurmacısı|Dondurma', 'Dondurmacı {K}', 'keçi sütünden|maraş usulü|külah · kâse'], seker: [1, 'Şekercisi|Helvacısı', 'Şekerci {K}', 'met helvası|lokum · akide|bayramlık'],
  optik: [1.5, 'Optik|Gözlük Evi', '{S} Optik', 'gözlük · lens|numaralı cam|güneş gözlüğü'], saat: [1, 'Saat Evi|Saatçilik', 'Saatçi {K}', 'tamir ve satış|pil değişimi'],
  foto: [1, 'Foto|Fotoğraf Stüdyosu', 'Foto {K}', 'vesikalık · düğün|albüm · baskı'], oyuncak: [1.5, 'Oyuncak|Oyuncakçısı', '{S} Oyuncak', 'her yaşa|eğitici oyunlar'],
  pet: [1, 'Pet Shop|Kuş Evi|Akvaryum', '{K} Pet', 'mama · kafes|kuş · balık · yem'], muzik: [1, 'Müzik Evi|Saz Evi', '{K} Usta Saz Evi', 'saz · gitar|bağlama yapımı · ders'],
  bisiklet: [1, 'Bisiklet|Bisikletçisi', 'Bisikletçi {K}', 'satış · bakım|lastik · zincir'], elektrik: [2, 'Elektrik|Aydınlatma|Avize', '{S} Elektrik', 'avize · tesisat|beyaz eşya servisi'],
  telefon: [2.5, 'İletişim|Telefon', '{S} İletişim', 'telefon · aksesuar|fatura ödeme|ekran değişimi'], antika: [.7, 'Antika|Eskici', 'Antikacı {K}', 'alınır · satılır|plak · radyo'],
  luletasi: [.7, 'Lületaşı|Lületaşı Atölyesi', '{K} Usta Lületaşı', 'el işi pipo · takı'], seramik: [.7, 'Seramik|Çini Atölyesi', '{K} Seramik', 'el yapımı|kurs verilir'],
  hali: [1, 'Halı|Kilim Evi', '{S} Halıcılık', 'halı · kilim|halı yıkama'], yorgan: [.8, 'Yorgan|Yorgancısı', 'Yorgancı {K}', 'yün · pamuk|yorgan · yastık'], zuccaciye: [1.5, 'Züccaciye|Ev Gereçleri', '{S} Züccaciye', 'cam · porselen|çeyiz paketi'],
  baharat: [1.2, 'Baharat|Aktarı', 'Aktar {K}', 'doğal ürünler|bitki çayları'], kuruyemis: [2, 'Kuruyemiş|Kuruyemişçisi', '{S} Kuruyemiş', 'günlük kavrulmuş|leblebi · çekirdek'], sarkuteri: [1.5, 'Şarküteri|Peynircisi', 'Peynirci {K}', 'köy peyniri · zeytin|bal · tereyağı'],
  giyim: [4, 'Giyim|Butik|Konfeksiyon', '{K} Butik|{S} Giyim', 'bay · bayan · çocuk|yeni sezon|uygun fiyat'], gelinlik: [.8, 'Gelinlik|Moda Evi', '{K} Gelinlik', 'özel dikim|kiralık · satılık'],
  emlak: [2.5, 'Emlak|Gayrimenkul', '{S} Emlak', 'kiralık · satılık|arsa · daire'], sigorta: [1.2, 'Sigorta|Sigortacılık', '{S} Sigorta', 'kasko · konut|trafik · DASK'],
  cilingir: [1, 'Çilingir|Anahtar', 'Çilingir {K}', '7/24 anahtar|oto anahtarı'], temizleme: [1.5, 'Kuru Temizleme|Çamaşırhane', '{S} Temizleme', 'ütü · leke|halı · battaniye'],
};
/* tabela renkleri: [biçim, zemin, yazı, tente] */
const LOOKS = [['kutu', '#1f3a5f', '#f3ead2', '#2a4c7a'], ['kutu', '#8a2d22', '#fbe6ae', '#8a2d22'], ['kutu', '#2f5d33', '#f5e9b8', '#3d7a3f'], ['kutu', '#e6dcc0', '#7a3a14', '#b86a24'], ['kutu', '#c4677e', '#fff3ee', '#c4677e'], ['kutu', '#2b2430', '#eab7c8', '#53384c'],
  ['kutu', '#d0891f', '#20242a', '#4a4d52'], ['kutu', '#e9e5df', '#2b2b2f', '#41444c'], ['kutu', '#1d5a72', '#e9f4f6', '#1d5a72'], ['kutu', '#4a2a7a', '#f1ecfa', '#5a3a8a'],
  ['isik', '#f4f2ec', '#b3231f', '#a3372a'], ['isik', '#f7ead0', '#9a2a18', '#7a2a1c'], ['isik', '#f4f6f8', '#1c4f9c', '#2a5ea8'], ['isik', '#eef2ee', '#1f6b52', '#2c7a5c'], ['isik', '#fbe04a', '#c2332b', '#c2332b'], ['isik', '#dff1fa', '#1e6e9a', '#3a8ab0'],
  ['ahsap', '#4a2c18', '#f1cd7a', '#b4432f'], ['ahsap', '#35452c', '#ecd9a4', '#4a6238'], ['ahsap', '#22262c', '#d9bd72', '#2f343c'], ['ahsap', '#5c1f1a', '#e9c98a', '#7a2a22'], ['ahsap', '#28402a', '#cfe29a', '#3a5a32'],
  ['harf', '', '#2b3440', '#2f3a48'], ['harf', '', '#6a2436', '#6a2436'], ['harf', '', '#1c3f52', '#1c5a70'], ['harf', '', '#4a2f1d', '#5a3d22'],
  ['ikili', '#2c8a7c', '#14453e', '#2c8a7c'], ['ikili', '#b4452c', '#4a241a', '#8f3522'], ['ikili', '#e2b62f', '#2f4a2a', '#557a3c'], ['ikili', '#d6a324', '#23303f', '#41444c']];

/** Sırayla yeni dükkân verir: önce elle yazılanlar, sonra üretilenler. Aynı ad iki kez çıkmaz. */
export function shopMaker(r) {
  const own = SHOPS.slice(), used = new Set(own.map(s => s[0])), pick = l => l[Math.floor(r() * l.length)];
  for (let i = own.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [own[i], own[k]] = [own[k], own[i]]; }
  const kinds = Object.keys(KINDS), total = kinds.reduce((a, k) => a + KINDS[k][0], 0);
  return () => {
    if (own.length) return own.shift();
    let t = r() * total, kind = kinds[0]; for (const k of kinds) if ((t -= KINDS[k][0]) < 0) { kind = k; break; }
    const [, nouns, people, subs] = KINDS[kind]; let name;
    for (let i = 0; i < 80; i++) { name = r() < .55 ? `${pick(WORDS)} ${pick(nouns.split('|'))}` : pick(people.split('|')).replace('{K}', pick(PEOPLE)).replace('{S}', pick(FAMILIES)); if (!used.has(name) && name.length < 27) break; }
    while (used.has(name)) name = `${pick(FAMILIES)} ${name}`;
    used.add(name);
    const [style, bg, fg, awn] = pick(LOOKS), font = style === 'isik' ? pick(['duz', 'kalin', 'serif']) : style === 'ahsap' ? 'serif' : pick(['serif', 'duz', 'kalin', 'elyazi']);
    return [name, pick(subs.split('|')), kind, style, bg, fg, font, pick(['cizgili', 'cizgili', 'duz', 'duz', 'sacak', 'yok']), awn];
  };
}
/** Apartman adları: her biri bir kez; liste tükenirse önüne "Yeni", "Öz" gelir, sonra soyadları kullanılır. */
export function aptMaker(r) {
  const base = [...new Set([...APARTMENTS, ...WORDS.slice(0, 40), ...FAMILIES])], shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } return l; };
  const prefixed = 'Yeni Öz Güzel Büyük Küçük Has Nur Altın Eski Ak Gök Yeşil Umut Sevgi Akın Şen'.split(' ').flatMap(p => base.filter(b => !b.includes(' ') && b !== p).map(b => `${p} ${b}`));
  const all = [...new Set([...shuffle(base), ...shuffle(prefixed)])];
  let n = 0; return () => all[n++ % all.length];
}

const FONTS = { serif: 'Georgia, "Times New Roman", serif', duz: '"Saira Semi Condensed", "Arial Narrow", Arial', kalin: '"Arial Black", "Saira Semi Condensed", Impact, sans-serif', elyazi: '"Segoe Script", "Brush Script MT", "Comic Sans MS", cursive' };
const CW = 640, CH = 128, SHRINK = .75;

/** Simge: merkez (x, y), yarıçap s. */
function icon(g, kind, x, y, s, col) {
  g.save(); g.translate(x, y); g.fillStyle = g.strokeStyle = col; g.lineWidth = s * .16; g.lineCap = 'round';
  const dot = (a, b, r) => { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); }, line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]); g.stroke(); };
  if (kind === 'cicek') { for (let k = 0; k < 6; k++) dot(Math.cos(k) * s * .55, Math.sin(k * 1.047) * s * .55, s * .34); g.fillStyle = '#fff'; dot(0, 0, s * .25); }
  else if (kind === 'pet') { dot(0, s * .25, s * .42); for (const [a, b] of [[-.62, -.2], [-.24, -.58], [.24, -.58], [.62, -.2]]) dot(a * s, b * s, s * .2); }
  else if (kind === 'lokanta') { line(-s * .5, -s * .7, -s * .5, s * .7); line(-s * .72, -s * .7, -s * .72, -s * .2, -s * .28, -s * .2, -s * .28, -s * .7); line(s * .45, -s * .7, s * .45, s * .7); g.beginPath(); g.ellipse(s * .45, -s * .35, s * .2, s * .4, 0, 0, 7); g.fill(); }
  else if (kind === 'tuhafiye') { line(-s * .6, s * .6, s * .6, -s * .6); g.lineWidth = s * .08; g.beginPath(); g.bezierCurveTo(s * .6, -s * .6, -s, -s * .7, -s * .2, 0); g.bezierCurveTo(s * .5, s * .6, s * .1, s * .9, s * .7, s * .55); g.stroke(); }
  else if (kind === 'cilingir') { g.beginPath(); g.arc(-s * .35, 0, s * .3, 0, 7); g.stroke(); line(-s * .05, 0, s * .75, 0, s * .75, s * .32); line(s * .48, 0, s * .48, s * .24); }
  else { line(-s * .7, s * .1, 0, -s * .6, s * .7, s * .1); line(-s * .48, -s * .05, -s * .48, s * .6, s * .48, s * .6, s * .48, -s * .05); }
  g.restore();
}

/** cells: gerekecek hücre sayısı (dükkân başına bir, iki levhaya bir). */
export function signAtlas(cells) {
  const W = CW * 2, H = CH * Math.max(1, Math.ceil(cells / 2)), canvas = makeCanvas(W * SHRINK, H * SHRINK, () => {}), g = canvas.getContext('2d'); g.scale(SHRINK, SHRINK);
  let next = 0, plates = 0, plateCell = 0, tex = null;
  const cell = () => { const k = next++; return [(k % 2) * CW, Math.floor(k / 2) * CH]; };
  const uv = (x, y, w, h) => [[(x + 1) / W, 1 - (y + h - 1) / H], [(x + w - 1) / W, 1 - (y + h - 1) / H], [(x + w - 1) / W, 1 - (y + 1) / H], [(x + 1) / W, 1 - (y + 1) / H]];
  const text = (str, x, y, size, max, col, font, weight = 700) => { g.font = `${weight} ${size}px ${FONTS[font]}`; const m = g.measureText(str).width, k = Math.min(1, max / m); g.save(); g.translate(x, y); g.scale(k, Math.min(1, k * 1.25)); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, 0, 0); g.restore(); };
  return {
    /** Dükkân tabelası; en: gerçek genişlik (m), boy: yükseklik (m). Yazı gerilmesin diye çizim yatayda sıkıştırılır. */
    shop(shop, wide, tall, onWall) {
      const [name, sub, kind, style, bg, fg, font] = shop, [x, y] = cell(), vw = CH * wide / tall, k = CW / vw;
      g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.translate(x, y); g.scale(k, 1);
      if (style === 'harf') {                                                   // zemin saydam: harfler doğrudan duvarda
        const light = onWall, ink = light ? fg : '#f4efe2'; g.lineJoin = 'round';
        g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowOffsetX = 3; g.shadowOffsetY = 4; text(name, vw / 2, sub ? 52 : 66, 82, vw - 24, ink, font); g.shadowColor = 'transparent';
        if (sub) text(sub.toLocaleUpperCase('tr'), vw / 2, 106, 27, vw * .8, ink, 'duz', 600);
      } else if (style === 'ikili') {
        g.fillStyle = '#f3efe6'; g.fillRect(0, 0, vw, CH); g.fillStyle = bg; g.fillRect(0, 0, CH * 1.05, CH); icon(g, kind, CH * .52, CH / 2, 42, '#f7f2e6');
        const cx = CH * 1.05 + (vw - CH * 1.05) / 2, max = vw - CH * 1.05 - 30; text(name, cx, 52, 70, max, fg, font); text(sub, cx, 101, 28, max, fg, 'duz', 600); g.fillStyle = bg; g.fillRect(CH * 1.05, CH - 8, vw, 8);
      } else {
        g.fillStyle = bg; g.fillRect(0, 0, vw, CH);
        if (style === 'ahsap') { for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,220,170'},${.04 + (i * 7 % 11) / 130})`; g.fillRect((i * 97) % vw - 60, (i * 53) % CH, 90 + (i * 31) % 180, 1 + i % 3); } g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(10, 10, vw - 20, CH - 20); g.lineWidth = 1.5; g.strokeRect(17, 17, vw - 34, CH - 34); }
        else if (style === 'kutu') { g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(9, 9, vw - 18, CH - 18); g.fillStyle = fg; for (const a of [34, vw - 34]) { g.beginPath(); g.arc(a, CH / 2, 6, 0, 7); g.fill(); } }
        else { g.fillStyle = fg; g.fillRect(0, CH - 13, vw, 13); g.fillRect(0, 0, vw, 6); }
        text(name, vw / 2, 52, style === 'isik' ? 66 : 70, vw - 100, fg, font); text(sub, vw / 2, 99, 28, vw - 120, fg, 'duz', 500);
      }
      g.restore();
      return { uv: uv(x, y, CW, CH), lit: style === 'isik' ? .42 : .2, style };
    },
    /** Apartman levhası: bir hücreye iki tane sığar. */
    plate(name, no) {
      if (plates % 2 === 0) plateCell = cell(); const x = plateCell[0] + (plates % 2) * 320, y = plateCell[1], dark = plates % 3; plates++;
      g.save(); g.translate(x, y); g.fillStyle = ['#1d3557', '#3b2a1c', '#2f3b34'][dark]; g.fillRect(0, 0, 320, 72); g.strokeStyle = '#d8c48a'; g.lineWidth = 3; g.strokeRect(5, 5, 310, 62);
      text(`${name} Apt.`, 136, 38, 38, 220, '#f2e8cc', 'serif'); g.fillStyle = '#d8c48a'; g.fillRect(258, 14, 2, 44); text(String(no), 288, 38, 34, 46, '#f2e8cc', 'duz'); g.restore();
      return { uv: uv(x, y, 320, 72), lit: .12 };
    },
    texture() { if (!tex) { tex = asTexture(canvas); tex.anisotropy = 8; } tex.needsUpdate = true; return tex; },
  };
}
