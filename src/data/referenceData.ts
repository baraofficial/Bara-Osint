// Data Referensi Resmi Publik Indonesia (NRKB Polri, Prefix Operator Seluler, Kode Unit PLN, Portal ATCS/Dishub)

export interface CctvPortalItem {
  name: string;
  city: string;
  url: string;
  ytQuery: string;
}

export const CCTV_PORTALS: { province: string; items: CctvPortalItem[] }[] = [
  {
    province: 'ACEH',
    items: [
      {
        name: 'CCTV Banda Aceh',
        city: 'Banda Aceh',
        url: 'https://bandaacehkota.go.id/',
        ytQuery: 'CCTV Banda Aceh live',
      },
    ],
  },
  {
    province: 'BALI',
    items: [
      {
        name: 'ATCS Denpasar',
        city: 'Denpasar',
        url: 'https://atcs.denpasarkota.go.id/',
        ytQuery: 'CCTV Denpasar Bali live',
      },
      {
        name: 'Bali Satu Data CCTV',
        city: 'Provinsi Bali',
        url: 'https://balisatu.baliprov.go.id/',
        ytQuery: 'CCTV Bali live 24 jam',
      },
    ],
  },
  {
    province: 'BANTEN',
    items: [
      {
        name: 'CCTV Kota Tangerang',
        city: 'Tangerang',
        url: 'https://tangerangkota.go.id/',
        ytQuery: 'CCTV Tangerang live',
      },
      {
        name: 'CCTV Kota Tangerang Selatan',
        city: 'Tangerang Selatan',
        url: 'https://tangsel.go.id/',
        ytQuery: 'CCTV Tangerang Selatan live',
      },
      {
        name: 'CCTV Provinsi Banten',
        city: 'Serang / Banten',
        url: 'https://bantenprov.go.id/',
        ytQuery: 'CCTV Banten live',
      },
    ],
  },
  {
    province: 'DI YOGYAKARTA',
    items: [
      {
        name: 'CCTV Jogja Kota',
        city: 'Yogyakarta',
        url: 'https://cctv.jogjakota.go.id/',
        ytQuery: 'CCTV Malioboro Yogyakarta live',
      },
      {
        name: 'CCTV Jogjaprov',
        city: 'DIY Provinsi',
        url: 'https://jogjaprov.go.id/',
        ytQuery: 'CCTV Jogja live 24 jam',
      },
      {
        name: 'Sleman CCTV',
        city: 'Sleman',
        url: 'https://slemankab.go.id/',
        ytQuery: 'CCTV Sleman Jogja live',
      },
      {
        name: 'Bantul CCTV',
        city: 'Bantul',
        url: 'https://bantulkab.go.id/',
        ytQuery: 'CCTV Bantul live',
      },
    ],
  },
  {
    province: 'DKI JAKARTA',
    items: [
      {
        name: 'Jakarta Smart City / Molecool',
        city: 'Jakarta',
        url: 'https://smartcity.jakarta.go.id/',
        ytQuery: 'CCTV Jakarta Bundaran HI live',
      },
      {
        name: 'ATCS Dishub DKI Jakarta',
        city: 'Jakarta Pusat',
        url: 'https://dishub.jakarta.go.id/',
        ytQuery: 'CCTV lalu lintas Jakarta live',
      },
    ],
  },
  {
    province: 'JAWA BARAT',
    items: [
      {
        name: 'ATCS Dishub Bandung',
        city: 'Bandung',
        url: 'https://atcs.bandung.go.id/',
        ytQuery: 'CCTV ATCS Bandung live',
      },
      {
        name: 'ATCS Bandung Barat',
        city: 'Bandung Barat',
        url: 'https://bandungbaratkab.go.id/',
        ytQuery: 'CCTV Lembang Bandung live',
      },
      {
        name: 'Bogor Smart City CCTV',
        city: 'Bogor',
        url: 'https://kotabogor.go.id/',
        ytQuery: 'CCTV Puncak Bogor live',
      },
      {
        name: 'ATCS Cianjur',
        city: 'Cianjur',
        url: 'https://cianjurkab.go.id/',
        ytQuery: 'CCTV Cianjur Puncak live',
      },
      {
        name: 'ATCS Cirebon',
        city: 'Cirebon',
        url: 'https://cirebonkota.go.id/',
        ytQuery: 'CCTV Cirebon live',
      },
      {
        name: 'ATCS Sumedang',
        city: 'Sumedang',
        url: 'https://sumedangkab.go.id/',
        ytQuery: 'CCTV Sumedang Tol Cisumdawu live',
      },
      {
        name: 'ATCS Tasikmalaya',
        city: 'Tasikmalaya',
        url: 'https://tasikmalayakota.go.id/',
        ytQuery: 'CCTV Tasikmalaya live',
      },
      {
        name: 'CCTV Bekasi',
        city: 'Bekasi',
        url: 'https://bekasikota.go.id/',
        ytQuery: 'CCTV Bekasi live',
      },
    ],
  },
  {
    province: 'JAWA TENGAH',
    items: [
      {
        name: 'Pantau Semarang',
        city: 'Semarang',
        url: 'https://pantausemar.semarangkota.go.id/',
        ytQuery: 'CCTV Semarang Simpang Lima live',
      },
      {
        name: 'CCTV Surakarta / Solo',
        city: 'Surakarta',
        url: 'https://surakarta.go.id/',
        ytQuery: 'CCTV Solo Surakarta live',
      },
      {
        name: 'ATCS Magelang',
        city: 'Magelang',
        url: 'https://magelangkota.go.id/',
        ytQuery: 'CCTV Magelang live',
      },
      {
        name: 'CCTV Salatiga',
        city: 'Salatiga',
        url: 'https://salatiga.go.id/',
        ytQuery: 'CCTV Salatiga live',
      },
    ],
  },
  {
    province: 'JAWA TIMUR',
    items: [
      {
        name: 'SITS Dishub Surabaya',
        city: 'Surabaya',
        url: 'https://sits.surabaya.go.id/',
        ytQuery: 'CCTV Surabaya live 24 jam',
      },
      {
        name: 'ATCS Kota Malang',
        city: 'Malang',
        url: 'https://malangkota.go.id/',
        ytQuery: 'CCTV Malang Kayutangan live',
      },
      {
        name: 'CCTV Kota Batu',
        city: 'Batu',
        url: 'https://batukota.go.id/',
        ytQuery: 'CCTV Alun Alun Batu live',
      },
      {
        name: 'CCTV Kota Kediri',
        city: 'Kediri',
        url: 'https://kedirikota.go.id/',
        ytQuery: 'CCTV Kediri live',
      },
    ],
  },
];

export interface PlatRegionInfo {
  wilayah: string;
  sub: string;
  provinsi: string;
  samsatPortal: string;
  suffixMap?: Record<string, string>;
}

export const PLAT_DATABASE: Record<string, PlatRegionInfo> = {
  B: {
    wilayah: 'DKI Jakarta, Kota/Kab. Tangerang, Kota/Kab. Bekasi, Kota Depok',
    sub: 'Polda Metro Jaya',
    provinsi: 'DKI Jakarta / Banten / Jawa Barat',
    samsatPortal: 'https://samsat-pkb2.jakarta.go.id/',
    suffixMap: {
      P: 'Jakarta Pusat',
      S: 'Jakarta Selatan',
      T: 'Jakarta Timur',
      B: 'Jakarta Barat',
      U: 'Jakarta Utara',
      E: 'Kota Depok',
      Z: 'Kota Depok',
      K: 'Kota Bekasi',
      F: 'Kabupaten Bekasi',
      C: 'Kota Tangerang',
      V: 'Kota Tangerang',
      G: 'Kabupaten Tangerang',
      N: 'Kabupaten Tangerang',
      W: 'Kota Tangerang Selatan',
    },
  },
  D: {
    wilayah: 'Kota Bandung, Kab. Bandung, Kab. Bandung Barat, Kota Cimahi',
    sub: 'Bandung Raya',
    provinsi: 'Jawa Barat',
    samsatPortal: 'https://bapenda.jabarprov.go.id/infopkb/',
    suffixMap: {
      A: 'Kota Bandung',
      B: 'Kota Bandung',
      C: 'Kota Bandung',
      D: 'Kota Bandung',
      E: 'Kota Bandung',
      F: 'Kota Bandung',
      S: 'Kota Cimahi',
      T: 'Kota Cimahi',
      U: 'Kab. Bandung Barat',
      X: 'Kab. Bandung Barat',
      V: 'Kab. Bandung',
      Y: 'Kab. Bandung',
      Z: 'Kab. Bandung',
    },
  },
  F: {
    wilayah: 'Kota/Kab. Bogor, Kota/Kab. Sukabumi, Kab. Cianjur',
    sub: 'Karesidenan Bogor',
    provinsi: 'Jawa Barat',
    samsatPortal: 'https://bapenda.jabarprov.go.id/infopkb/',
  },
  E: {
    wilayah: 'Kota/Kab. Cirebon, Indramayu, Majalengka, Kuningan',
    sub: 'Karesidenan Cirebon',
    provinsi: 'Jawa Barat',
    samsatPortal: 'https://bapenda.jabarprov.go.id/infopkb/',
  },
  Z: {
    wilayah: 'Garut, Tasikmalaya, Ciamis, Sumedang, Banjar, Pangandaran',
    sub: 'Priangan Timur',
    provinsi: 'Jawa Barat',
    samsatPortal: 'https://bapenda.jabarprov.go.id/infopkb/',
  },
  T: {
    wilayah: 'Purwakarta, Karawang, Subang',
    sub: 'Purwasuka',
    provinsi: 'Jawa Barat',
    samsatPortal: 'https://bapenda.jabarprov.go.id/infopkb/',
  },
  A: {
    wilayah: 'Serang, Cilegon, Pandeglang, Lebak, sebagian Tangerang',
    sub: 'Polda Banten',
    provinsi: 'Banten',
    samsatPortal: 'https://infopkb.bantenprov.go.id/',
  },
  N: {
    wilayah: 'Kota/Kab. Malang, Kota Batu, Probolinggo, Pasuruan, Lumajang',
    sub: 'Karesidenan Malang',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
    suffixMap: {
      A: 'Kota Malang',
      B: 'Kota Malang',
      C: 'Kota Malang',
      E: 'Kota Malang',
      D: 'Kabupaten Malang',
      F: 'Kabupaten Malang',
      G: 'Kabupaten Malang',
      H: 'Kabupaten Malang',
      I: 'Kabupaten Malang',
      J: 'Kabupaten Malang',
      K: 'Kota Batu',
      L: 'Kota Batu',
      M: 'Kabupaten Probolinggo',
      N: 'Kabupaten Probolinggo',
      P: 'Kabupaten Probolinggo',
      Q: 'Kota Probolinggo',
      R: 'Kota Probolinggo',
      S: 'Kota Probolinggo',
      T: 'Kabupaten Pasuruan',
      W: 'Kabupaten Pasuruan',
      V: 'Kota Pasuruan',
      X: 'Kota Pasuruan',
      U: 'Kabupaten Lumajang',
      Y: 'Kabupaten Lumajang',
      Z: 'Kabupaten Lumajang',
    },
  },
  L: {
    wilayah: 'Kota Surabaya',
    sub: 'Polrestabes Surabaya',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  W: {
    wilayah: 'Kab. Sidoarjo, Kab. Gresik',
    sub: 'Gerbangkertosusila',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  M: {
    wilayah: 'Bangkalan, Sampang, Pamekasan, Sumenep',
    sub: 'Pulau Madura',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  P: {
    wilayah: 'Jember, Banyuwangi, Bondowoso, Situbondo',
    sub: 'Karesidenan Besuki',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  AG: {
    wilayah: 'Kediri, Blitar, Tulungagung, Trenggalek, Nganjuk',
    sub: 'Karesidenan Kediri',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  AE: {
    wilayah: 'Madiun, Ngawi, Magetan, Ponorogo, Pacitan',
    sub: 'Karesidenan Madiun',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  S: {
    wilayah: 'Bojonegoro, Tuban, Lamongan, Mojokerto, Jombang',
    sub: 'Karesidenan Bojonegoro',
    provinsi: 'Jawa Timur',
    samsatPortal: 'https://info.dipendajatim.go.id/esamsat/',
  },
  H: {
    wilayah: 'Kota/Kab. Semarang, Salatiga, Kendal, Demak',
    sub: 'Semarang Raya',
    provinsi: 'Jawa Tengah',
    samsatPortal: 'https://bapenda.jatengprov.go.id/',
  },
  AD: {
    wilayah: 'Surakarta / Solo, Sukoharjo, Boyolali, Klaten, Wonogiri, Karanganyar, Sragen',
    sub: 'Solo Raya',
    provinsi: 'Jawa Tengah',
    samsatPortal: 'https://bapenda.jatengprov.go.id/',
  },
  AB: {
    wilayah: 'Kota Yogyakarta, Sleman, Bantul, Gunungkidul, Kulon Progo',
    sub: 'DIY Yogyakarta',
    provinsi: 'DI Yogyakarta',
    samsatPortal: 'https://samsatsleman.jogjaprov.go.id/',
  },
  K: {
    wilayah: 'Pati, Kudus, Jepara, Rembang, Blora, Grobogan',
    sub: 'Karesidenan Pati',
    provinsi: 'Jawa Tengah',
    samsatPortal: 'https://bapenda.jatengprov.go.id/',
  },
  AA: {
    wilayah: 'Magelang, Purworejo, Temanggung, Wonosobo, Kebumen',
    sub: 'Karesidenan Kedu',
    provinsi: 'Jawa Tengah',
    samsatPortal: 'https://bapenda.jatengprov.go.id/',
  },
  R: {
    wilayah: 'Banyumas, Cilacap, Purbalingga, Banjarnegara',
    sub: 'Banyumas Raya',
    provinsi: 'Jawa Tengah',
    samsatPortal: 'https://bapenda.jatengprov.go.id/',
  },
  G: {
    wilayah: 'Pekalongan, Tegal, Brebes, Batang, Pemalang',
    sub: 'Karesidenan Pekalongan',
    provinsi: 'Jawa Tengah',
    samsatPortal: 'https://bapenda.jatengprov.go.id/',
  },
  DK: {
    wilayah: 'Denpasar, Badung, Gianyar, Tabanan, Buleleng, Klungkung, Bangli, Karangasem, Jembrana',
    sub: 'Pulau Bali',
    provinsi: 'Bali',
    samsatPortal: 'https://portal.baliprov.go.id/',
  },
  DR: { wilayah: 'Mataram, Lombok Barat, Lombok Tengah, Lombok Timur, Lombok Utara', sub: 'Pulau Lombok', provinsi: 'Nusa Tenggara Barat', samsatPortal: 'https://bappenda.ntbprov.go.id/' },
  EA: { wilayah: 'Sumbawa, Sumbawa Barat, Dompu, Bima', sub: 'Pulau Sumbawa', provinsi: 'Nusa Tenggara Barat', samsatPortal: 'https://bappenda.ntbprov.go.id/' },
  DH: { wilayah: 'Kupang, Timor Tengah Selatan/Utara, Belu, Rote Ndao', sub: 'Timor & Sekitarnya', provinsi: 'Nusa Tenggara Timur', samsatPortal: 'https://bapenda.nttprov.go.id/' },
  EB: { wilayah: 'Ende, Sikka, Flores Timur, Ngada, Manggarai, Lembata', sub: 'Pulau Flores', provinsi: 'Nusa Tenggara Timur', samsatPortal: 'https://bapenda.nttprov.go.id/' },
  ED: { wilayah: 'Sumba Timur, Sumba Barat, Sumba Tengah, Sumba Barat Daya', sub: 'Pulau Sumba', provinsi: 'Nusa Tenggara Timur', samsatPortal: 'https://bapenda.nttprov.go.id/' },
  BL: { wilayah: 'Banda Aceh, Sabang, Lhokseumawe, Langsa, Aceh Besar, Pidie, Meulaboh', sub: 'Polda Aceh', provinsi: 'Aceh', samsatPortal: 'https://bpk.acehprov.go.id/' },
  BK: { wilayah: 'Medan, Deli Serdang, Binjai, Karo, Langkat, Tebing Tinggi, Asahan, Pematangsiantar', sub: 'Sumatera Utara Pantai Timur', provinsi: 'Sumatera Utara', samsatPortal: 'https://bpprd.sumutprov.go.id/' },
  BB: { wilayah: 'Tapanuli, Sibolga, Padangsidimpuan, Nias', sub: 'Sumatera Utara Pantai Barat', provinsi: 'Sumatera Utara', samsatPortal: 'https://bpprd.sumutprov.go.id/' },
  BA: { wilayah: 'Padang, Bukittinggi, Pariaman, Solok, Payakumbuh', sub: 'Minangkabau', provinsi: 'Sumatera Barat', samsatPortal: 'https://bapenda.sumbarprov.go.id/' },
  BM: { wilayah: 'Pekanbaru, Dumai, Kampar, Siak, Bengkalis, Indragiri', sub: 'Riau Daratan', provinsi: 'Riau', samsatPortal: 'https://bapenda.riau.go.id/' },
  BP: { wilayah: 'Batam, Tanjungpinang, Bintan, Karimun, Natuna', sub: 'Kepulauan Riau', provinsi: 'Kepulauan Riau', samsatPortal: 'https://bapenda.kepriprov.go.id/' },
  BG: { wilayah: 'Palembang, Ogan Ilir, Banyuasin, Musi, Prabumulih, Lubuklinggau', sub: 'Sumatera Selatan', provinsi: 'Sumatera Selatan', samsatPortal: 'https://bapenda.sumselprov.go.id/' },
  BE: { wilayah: 'Bandar Lampung, Metro, Lampung Selatan, Lampung Tengah, Lampung Utara', sub: 'Lampung', provinsi: 'Lampung', samsatPortal: 'https://bapenda.lampungprov.go.id/' },
  BD: { wilayah: 'Bengkulu, Rejang Lebong, Bengkulu Utara', sub: 'Bengkulu', provinsi: 'Bengkulu', samsatPortal: 'https://bapenda.bengkuluprov.go.id/' },
  BH: { wilayah: 'Jambi, Muaro Jambi, Batanghari, Bungo, Merangin, Kerinci', sub: 'Jambi', provinsi: 'Jambi', samsatPortal: 'https://jambiprov.go.id/' },
  BN: { wilayah: 'Pangkal Pinang, Bangka, Belitung', sub: 'Bangka Belitung', provinsi: 'Kep. Bangka Belitung', samsatPortal: 'https://bakuda.babelprov.go.id/' },
  KB: { wilayah: 'Pontianak, Singkawang, Sambas, Ketapang, Sintang', sub: 'Kalimantan Barat', provinsi: 'Kalimantan Barat', samsatPortal: 'https://bapenda.kalbarprov.go.id/' },
  DA: { wilayah: 'Banjarmasin, Banjarbaru, Martapura, Barito Kuala, Tanah Laut', sub: 'Kalimantan Selatan', provinsi: 'Kalimantan Selatan', samsatPortal: 'https://bakeuda.kalselprov.go.id/' },
  KH: { wilayah: 'Palangka Raya, Kotawaringin, Kapuas, Barito', sub: 'Kalimantan Tengah', provinsi: 'Kalimantan Tengah', samsatPortal: 'https://bapenda.kalteng.go.id/' },
  KT: { wilayah: 'Balikpapan, Samarinda, Kutai Kartanegara, Bontang, IKN Nusantara', sub: 'Kalimantan Timur', provinsi: 'Kalimantan Timur', samsatPortal: 'https://bapenda.kaltimprov.go.id/' },
  KU: { wilayah: 'Tarakan, Nunukan, Malinau, Bulungan', sub: 'Kalimantan Utara', provinsi: 'Kalimantan Utara', samsatPortal: 'https://bapenda.kaltaraprov.go.id/' },
  DB: { wilayah: 'Manado, Tomohon, Bitung, Minahasa', sub: 'Sulawesi Utara Daratan', provinsi: 'Sulawesi Utara', samsatPortal: 'https://bapenda.sulutprov.go.id/' },
  DL: { wilayah: 'Sangihe, Talaud, Sitaro', sub: 'Kepulauan Nusa Utara', provinsi: 'Sulawesi Utara', samsatPortal: 'https://bapenda.sulutprov.go.id/' },
  DM: { wilayah: 'Gorontalo, Limboto, Pohuwato, Bone Bolango', sub: 'Gorontalo', provinsi: 'Gorontalo', samsatPortal: 'https://bapenda.gorontaloprov.go.id/' },
  DN: { wilayah: 'Palu, Donggala, Poso, Tolitoli, Luwuk Banggai', sub: 'Sulawesi Tengah', provinsi: 'Sulawesi Tengah', samsatPortal: 'https://bapenda.sultengprov.go.id/' },
  DT: { wilayah: 'Kendari, Bau-Bau, Konawe, Kolaka, Muna, Buton', sub: 'Sulawesi Tenggara', provinsi: 'Sulawesi Tenggara', samsatPortal: 'https://bapenda.sultraprov.go.id/' },
  DD: { wilayah: 'Makassar, Gowa, Maros, Pangkep, Takalar, Jeneponto, Bantaeng, Bulukumba, Selayar', sub: 'Sulawesi Selatan Selatan', provinsi: 'Sulawesi Selatan', samsatPortal: 'https://bapenda.sulselprov.go.id/' },
  DP: { wilayah: 'Parepare, Barru, Sidrap, Pinrang, Enrekang, Luwu, Palopo, Tana Toraja', sub: 'Sulawesi Selatan Utara', provinsi: 'Sulawesi Selatan', samsatPortal: 'https://bapenda.sulselprov.go.id/' },
  DW: { wilayah: 'Bone, Soppeng, Wajo, Sinjai', sub: 'Sulawesi Selatan Tengah', provinsi: 'Sulawesi Selatan', samsatPortal: 'https://bapenda.sulselprov.go.id/' },
  DC: { wilayah: 'Mamuju, Majene, Polewali Mandar, Pasangkayu, Mamasa', sub: 'Sulawesi Barat', provinsi: 'Sulawesi Barat', samsatPortal: 'https://bapenda.sulbarprov.go.id/' },
  DE: { wilayah: 'Ambon, Maluku Tengah, Seram, Buru', sub: 'Kepulauan Maluku', provinsi: 'Maluku', samsatPortal: 'https://bapenda.malukuprov.go.id/' },
  DG: { wilayah: 'Ternate, Tidore, Halmahera', sub: 'Maluku Utara', provinsi: 'Maluku Utara', samsatPortal: 'https://malutprov.go.id/' },
  PA: { wilayah: 'Jayapura, Keerom, Sarmi, Merauke, Mimika, Biak', sub: 'Papua', provinsi: 'Papua', samsatPortal: 'https://bapenda.papua.go.id/' },
  PB: { wilayah: 'Manokwari, Sorong, Raja Ampat, Fakfak', sub: 'Papua Barat & Barat Daya', provinsi: 'Papua Barat', samsatPortal: 'https://papuabaratprov.go.id/' },
};

export interface OperatorPrefixInfo {
  operator: string;
  brand: string;
  network: string;
  colorClass: string;
}

export const INDONESIAN_PREFIXES: Record<string, OperatorPrefixInfo> = {
  '0811': { operator: 'Telkomsel', brand: 'Kartu Halo (Pascabayar)', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0812': { operator: 'Telkomsel', brand: 'simPATI / Telkomsel Prabayar', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0813': { operator: 'Telkomsel', brand: 'simPATI / Telkomsel Prabayar', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0821': { operator: 'Telkomsel', brand: 'simPATI / Telkomsel Prabayar', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0822': { operator: 'Telkomsel', brand: 'Loop / Telkomsel Prabayar', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0823': { operator: 'Telkomsel', brand: 'Kartu As / Telkomsel Prabayar', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0851': { operator: 'Telkomsel', brand: 'by.U / Kartu As', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0852': { operator: 'Telkomsel', brand: 'Kartu As', network: '4G LTE / 5G', colorClass: 'text-red-400' },
  '0853': { operator: 'Telkomsel', brand: 'Kartu As', network: '4G LTE / 5G', colorClass: 'text-red-400' },

  '0814': { operator: 'Indosat Ooredoo Hutchison', brand: 'IM3 M2M / Broadband', network: '4G LTE / 5G', colorClass: 'text-amber-400' },
  '0815': { operator: 'Indosat Ooredoo Hutchison', brand: 'Matrix / Mentari', network: '4G LTE / 5G', colorClass: 'text-amber-400' },
  '0816': { operator: 'Indosat Ooredoo Hutchison', brand: 'Mentari / Matrix', network: '4G LTE / 5G', colorClass: 'text-amber-400' },
  '0855': { operator: 'Indosat Ooredoo Hutchison', brand: 'Matrix Auto', network: '4G LTE / 5G', colorClass: 'text-amber-400' },
  '0856': { operator: 'Indosat Ooredoo Hutchison', brand: 'IM3 Ooredoo', network: '4G LTE / 5G', colorClass: 'text-amber-400' },
  '0857': { operator: 'Indosat Ooredoo Hutchison', brand: 'IM3 Ooredoo', network: '4G LTE / 5G', colorClass: 'text-amber-400' },
  '0858': { operator: 'Indosat Ooredoo Hutchison', brand: 'Mentari Ooredoo', network: '4G LTE / 5G', colorClass: 'text-amber-400' },

  '0895': { operator: 'Indosat Ooredoo Hutchison', brand: 'Tri (3) Indonesia', network: '4G LTE', colorClass: 'text-purple-400' },
  '0896': { operator: 'Indosat Ooredoo Hutchison', brand: 'Tri (3) Indonesia', network: '4G LTE', colorClass: 'text-purple-400' },
  '0897': { operator: 'Indosat Ooredoo Hutchison', brand: 'Tri (3) Indonesia', network: '4G LTE', colorClass: 'text-purple-400' },
  '0898': { operator: 'Indosat Ooredoo Hutchison', brand: 'Tri (3) Indonesia', network: '4G LTE', colorClass: 'text-purple-400' },
  '0899': { operator: 'Indosat Ooredoo Hutchison', brand: 'Tri (3) Indonesia', network: '4G LTE', colorClass: 'text-purple-400' },

  '0817': { operator: 'XL Axiata', brand: 'XL Prabayar / Prioritas', network: '4G LTE / 5G', colorClass: 'text-blue-400' },
  '0818': { operator: 'XL Axiata', brand: 'XL Prabayar / Prioritas', network: '4G LTE / 5G', colorClass: 'text-blue-400' },
  '0819': { operator: 'XL Axiata', brand: 'XL Prabayar', network: '4G LTE / 5G', colorClass: 'text-blue-400' },
  '0859': { operator: 'XL Axiata', brand: 'XL Prabayar', network: '4G LTE / 5G', colorClass: 'text-blue-400' },
  '0877': { operator: 'XL Axiata', brand: 'XL Prabayar', network: '4G LTE / 5G', colorClass: 'text-blue-400' },
  '0878': { operator: 'XL Axiata', brand: 'XL Prabayar', network: '4G LTE / 5G', colorClass: 'text-blue-400' },

  '0831': { operator: 'XL Axiata', brand: 'AXIS', network: '4G LTE', colorClass: 'text-fuchsia-400' },
  '0832': { operator: 'XL Axiata', brand: 'AXIS', network: '4G LTE', colorClass: 'text-fuchsia-400' },
  '0833': { operator: 'XL Axiata', brand: 'AXIS', network: '4G LTE', colorClass: 'text-fuchsia-400' },
  '0838': { operator: 'XL Axiata', brand: 'AXIS', network: '4G LTE', colorClass: 'text-fuchsia-400' },

  '0881': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0882': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0883': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0884': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0885': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0886': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0887': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0888': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
  '0889': { operator: 'Smartfren Telecom', brand: 'Smartfren', network: '4G LTE Only', colorClass: 'text-pink-400' },
};

export const PLN_UNIT_CODES: Record<string, { unit: string; wilayah: string }> = {
  '11': { unit: 'PLN UIW Aceh', wilayah: 'Provinsi Aceh' },
  '12': { unit: 'PLN UID Sumatera Utara', wilayah: 'Sumatera Utara' },
  '13': { unit: 'PLN UID Sumatera Barat', wilayah: 'Sumatera Barat' },
  '14': { unit: 'PLN UID Riau & Kepri', wilayah: 'Riau & Kepulauan Riau' },
  '17': { unit: 'PLN UID S2JB', wilayah: 'Sumsel, Jambi, Bengkulu' },
  '18': { unit: 'PLN UID Lampung', wilayah: 'Lampung' },
  '21': { unit: 'PLN UIW Bangka Belitung', wilayah: 'Kep. Bangka Belitung' },
  '31': { unit: 'PLN UID Kalimantan Barat', wilayah: 'Kalimantan Barat' },
  '32': { unit: 'PLN UID Kalselteng', wilayah: 'Kalimantan Selatan & Tengah' },
  '33': { unit: 'PLN UID Kaltimra', wilayah: 'Kalimantan Timur & Utara' },
  '41': { unit: 'PLN UID Suluttenggo', wilayah: 'Sulut, Sulteng, Gorontalo' },
  '42': { unit: 'PLN UID Sulselrabar', wilayah: 'Sulsel, Sultra, Sulbar' },
  '51': { unit: 'PLN UID Jawa Timur', wilayah: 'Jawa Timur' },
  '52': { unit: 'PLN UID Jawa Tengah & DIY', wilayah: 'Jawa Tengah & DI Yogyakarta' },
  '53': { unit: 'PLN UID Jawa Barat', wilayah: 'Jawa Barat' },
  '54': { unit: 'PLN UID Jakarta Raya / Banten', wilayah: 'DKI Jakarta & Banten' },
  '55': { unit: 'PLN UID Bali', wilayah: 'Bali' },
  '56': { unit: 'PLN UIW Nusa Tenggara Barat', wilayah: 'Nusa Tenggara Barat' },
  '57': { unit: 'PLN UIW Nusa Tenggara Timur', wilayah: 'Nusa Tenggara Timur' },
  '61': { unit: 'PLN UIW Maluku & Maluku Utara', wilayah: 'Maluku & Maluku Utara' },
  '62': { unit: 'PLN UIW Papua & Papua Barat', wilayah: 'Papua & Papua Barat' },
};
