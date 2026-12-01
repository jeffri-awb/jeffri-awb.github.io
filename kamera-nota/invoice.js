'use strict';
/* Foto invoice v1 (1 Des 2026, belum terbit) — Portal Asia Group · Laporan Supply Chain › Invoice menyusul.
   Laporan Jeffri 1 Des 2026 11.12 WIB: "bidikannya ga ada seperti foto nota harian". Foto invoice dulu hanya lewat
   kamera bawaan HP (input file di Portal), jadi tanpa bingkai. Halaman ini = kamera Portal dengan bingkai untuk invoice.
   ACC: pratinjau 11.25, "gas perbaikannya" 11.26 WIB (pilihan "A dan B sekaligus").
   Halaman TERPISAH dari kamera nota (index.html + kamera.js), sama dengan cek-stok.html: Foto nota yang dipakai admin
   tiap hari tidak ikut berubah. kamera.css dan cek-stok.css dipakai bersama, apa adanya.
   Dibuka Portal di tab baru: #v=1&api&t&o&on&f&s&g&tgl&j(&kj&ad) — f faktur, s supplier, g nilai, tgl tanggal faktur,
   j nomor kertas, kj judul tolakan Purchasing (Ditolak: …), ad=1 bila sudah ada foto invoice (foto baru mengganti).
   - Fragmen (#) tidak terkirim ke hosting dan langsung dihapus dari alamat. Salinannya hanya di sessionStorage tab ini
     (kamera-invoice-v1), supaya muat ulang tetap jalan. Yang cacat = layar "Buka dari Portal".
   - Kirim: doPost nota-foto mode 'invoice' (pintu yang sama dengan kamera nota, lbPintuKamera_ → lbPutusFotoInv_). Tiap
     foto = set baru (idSet baru); ulangan otomatis dan Coba kirim lagi memakai idFoto + idSet yang SAMA (server menjawab
     ulangan dari catatannya, tidak ada foto ganda).
   - Langsung dikirim sesudah dijepret, tanpa IndexedDB dan tanpa antrean latar. TIDAK ada input file: tanpa galeri.
   - Bingkai Mendatar | Tegak seperti kamera.js v5 (pilihan diingat di HP dengan kunci sendiri, kamera-invoice-bingkai,
     supaya pilihan Foto nota tidak ikut berubah). Foto = isi bingkai saja.
   - Semua teks dari Portal ditulis lewat textContent.
   Logika kamera disalin dari cek-stok.js v1 (salinan kamera.js v9). */
(() => {
  const UJI = window.__ujiInvoice || {};                 // hanya diisi uji otomatis, untuk memperpendek jeda
  const $ = id => document.getElementById(id);
  const SISI_MAKS = 1600, BITA_MAKS = 330 * 1024, PESAN_MAKS = 300;
  const JEDA_ULANG = UJI.jeda || [1000, 3000, 7000];
  const BATAS_JAWAB = UJI.batas || 25000;
  const BATAS_DIAM = UJI.diam || 20000;
  const LAJU_MIN = UJI.laju || 8 * 1024;
  const BATAS_PERIKSA = UJI.batasPeriksa || 15000;
  const SISA_TOKEN_MIN = 10 * 60 * 1000, TOKEN_MAKS = 4 * 3600 * 1000;
  const KUNCI_SESI = 'kamera-invoice-v1', KUNCI_FLASH = 'kamera-invoice-flash', KUNCI_BINGKAI = 'kamera-invoice-bingkai';
  const KODE_ULANG = new Set(['sibuk', 'belum-pasti', 'gagal']);
  const KODE_BERHENTI = new Set(['token', 'sesi', 'akses', 'lihat']);
  const AWALAN_JPEG = 'data:image/jpeg;base64,';
  const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  /* Bingkai (kamera.js v5): Mendatar 3:2, lebar 80%, tinggi paling banyak 70%; Tegak 3:4, tinggi paling banyak 72%. */
  const BINGKAI = {
    mendatar: {rasio: 3 / 2, tinggiMaks: 0.7, petunjuk: 'Masukkan invoice mendatar ke dalam bingkai'},
    tegak: {rasio: 3 / 4, tinggiMaks: 0.72, petunjuk: 'Masukkan invoice tegak ke dalam bingkai'}
  };
  const LEBAR_BINGKAI = 0.8, NAIK_BINGKAI = 0.04;

  const KABAR = {
    token: ['Buka lagi dari Portal', 'Tutup halaman ini, kembali ke Portal, lalu tekan Foto invoice lagi.'],
    akses: ['Belum ada akses', 'Akun ini belum diberi akses Foto nota. Minta Super Admin menambahkannya di Akun & akses.'],
    lihat: ['Mode lihat saja', 'Kamu sedang melihat sebagai akun lain, jadi tidak bisa menyimpan.'],
    isian: ['Belum tersimpan', 'Foto ini belum bisa disimpan. Foto ulang invoicenya.'],
    sibuk: ['Sedang ramai', 'Portal sedang menyimpan pekerjaan lain. Tekan Coba kirim lagi.'],
    'belum-pasti': ['Belum pasti tersimpan', 'Tekan Coba kirim lagi. Foto yang sama tidak tersimpan dua kali.'],
    gagal: ['Belum berhasil', 'Ada gangguan di Portal. Tekan Coba kirim lagi; kalau masih gagal, kabari Super Admin.'],
    jaringan: ['Koneksi terputus', 'Belum terkirim. Periksa sinyal, lalu tekan Coba kirim lagi.']
  };
  KABAR.sesi = KABAR.token;
  const KABAR_HAMPIR = ['Buka lagi dari Portal', 'Waktu halaman ini hampir habis. Tutup halaman ini, kembali ke Portal, lalu ' +
    'tekan Foto invoice lagi.', 'Kembali ke Portal'];

  const S = {
    p: null, layar: '', sibuk: false, kabarKirim: '', nomorFoto: 0, nomorPeriksa: 0, jamPortal: null, sisaToken: null,
    foto: null,                    // {url, w, h, idFoto, idSet} — hanya di memori halaman ini
    olah: 0, gagal: null,          // gagal: {ulang: bool, teks}
    bingkai: 'mendatar',
    /* kamera (salinan cek-stok.js v1) */
    stream: null, nomorKamera: 0, flash: true, bisaFlash: false,
    hadap: 'environment', bisaPutar: false, putarDari: '', pesanPutar: '', jamPutar: 0, putarMati: false,
    idKamera: {user: '', environment: ''}
  };

  /* ---------- bantuan kecil ---------- */
  function idAcak() {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  }
  function potongHuruf(s, n) { const a = Array.from(s); return a.length <= n ? s : a.slice(0, n - 1).join('') + '…'; }
  function hariPendek(t) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return HARI_PENDEK[d.getDay()] + ', ' + Number(m[3]) + ' ' + BULAN_PENDEK[Number(m[2]) - 1];
  }
  function rupiah(g) {
    const n = Math.round(Number(g));
    if (!/^-?\d{1,15}(\.\d{1,4})?$/.test(g) || !isFinite(n)) return '';
    return 'Rp ' + (n < 0 ? '-' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function tunggu(ms) { return new Promise(r => setTimeout(r, ms)); }
  function el(tag, kelas, teks) {
    const e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks !== undefined) e.textContent = teks;
    return e;
  }
  function ikon(nama) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    s.setAttribute('aria-hidden', 'true');
    u.setAttribute('href', '#i-' + nama);
    s.append(u);
    return s;
  }
  /* Isi dibangun ulang hanya bila tampilannya berubah (tombol yang diganti di tengah sentuhan membuat ketukan hilang). */
  function gantiIsi(w, kelas, anak) {
    const baru = document.createElement('div');
    anak.forEach(a => baru.append(a));
    const lama = w.childNodes, kini = baru.childNodes;
    if (w.className === kelas && lama.length === kini.length && Array.from(lama).every((n, i) => n.isEqualNode(kini[i]))) return;
    w.className = kelas;
    w.textContent = '';
    while (baru.firstChild) w.append(baru.firstChild);
  }
  function pesanPortal(j) {
    const s = j && typeof j.pesan === 'string' ? j.pesan.trim() : '';
    return s ? potongHuruf(s, PESAN_MAKS) : '';
  }

  /* ---------- data dari Portal ---------- */
  const KUNCI_FRAGMEN = ['v', 'api', 't', 'o', 'on', 'f', 's', 'g', 'tgl', 'j', 'kj', 'ad'];
  /* teks tampilan dari Portal: tanda kendali jadi spasi, terlalu panjang dipotong (bukan alasan menolak alamat) */
  const bersih = (s, n) => potongHuruf(String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim(), n);
  function bacaFragmen(h) {
    const q = new URLSearchParams(String(h || '').replace(/^#/, '')), p = {};
    KUNCI_FRAGMEN.forEach(k => { p[k] = (q.get(k) || '').trim(); });
    return sah(p) ? p : null;
  }
  /* Daftar putih untuk yang dikirim ke Portal (api/t/o sama dengan cek-stok.js; f dan tgl sama dengan kamera.js v3).
     Yang cacat = layar "Buka dari Portal". Teks tampilan (on, s, j, kj) dan g tidak pernah membuat alamat ditolak. */
  function sah(p) {
    return !!p && typeof p === 'object' && p.v === '1'
      && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{10,}\/exec$/.test(String(p.api))
      && /^[a-f0-9]{32}$/.test(String(p.t))
      && /^[A-Za-z0-9_-]{2,40}$/.test(String(p.o))
      && typeof p.f === 'string' && p.f.length > 0 && p.f.length <= 64
      && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(p.tgl))
      && ['on', 's', 'g', 'j', 'kj', 'ad'].every(k => typeof p[k] === 'string');
  }
  function simpanSesi() {
    try { sessionStorage.setItem(KUNCI_SESI, JSON.stringify({p: S.p})); } catch (e) { /* tanpa simpanan: muat ulang minta buka dari Portal */ }
  }
  function bacaSesi() {
    try {
      const x = JSON.parse(sessionStorage.getItem(KUNCI_SESI) || 'null');
      if (x && x.p && typeof x.p === 'object') {
        const p = KUNCI_FRAGMEN.reduce((o, k) => (o[k] = typeof x.p[k] === 'string' ? x.p[k] : '', o), {});
        if (sah(p)) return p;
      }
    } catch (e) { /* abaikan */ }
    return null;
  }
  function hapusSesi() {
    try { sessionStorage.removeItem(KUNCI_SESI); } catch (e) { /* abaikan */ }
  }

  /* ---------- jam Portal (K2 kamera.js): sisa waktu = sampai − kini, keduanya jam Portal ---------- */
  function catatJam(sampai, kini) {
    const n = Number(sampai), k = Number(kini), sisa = n - k, ada = typeof kini === 'number' && isFinite(k) && k > 0;
    S.jamPortal = ada ? {kini: k, pada: performance.now(), padaJam: Date.now()} : null;
    S.sisaToken = ada && isFinite(n) && n > 0 && sisa > -5 * 60000 && sisa <= TOKEN_MAKS + 5 * 60000
      ? {sisa, pada: performance.now(), padaJam: Date.now()} : null;
  }
  function berlalu(s) {
    const monoton = performance.now() - s.pada, jam = Date.now() - s.padaJam;
    return Math.max(monoton, isFinite(jam) ? jam : monoton);
  }
  function sisaToken() { return S.sisaToken ? S.sisaToken.sisa - berlalu(S.sisaToken) : Infinity; }

  /* ---------- layar ---------- */
  function tampil(nama) {
    S.layar = nama;
    ['invoice', 'kamera', 'tolak', 'selesai', 'pesan'].forEach(n => { $(n).hidden = n !== nama; });
    try { $('warna-tema').setAttribute('content', nama === 'kamera' ? '#000000' : '#ffffff'); } catch (e) { /* hanya warna bilah */ }   // ds-izin: warna bilah peramban di layar kamera gelap (sama dengan kamera.js)
    document.querySelectorAll('.cs-tutup-ket').forEach(k => { k.hidden = true; });
    if (nama === 'kamera') letakKotak();
  }
  function layarPesan(judul, isi) {
    matikanKamera();
    tutupPopup(false);
    S.sibuk = false;
    $('pesan-judul').textContent = judul;
    $('pesan-isi').textContent = isi;
    tampil('pesan');
    $('t-pesan-kembali').focus({preventScroll: true});
  }
  const namaKertas = () => bersih(S.p.j, 64) || bersih(S.p.f, 64);
  function isiKepala() {
    const p = S.p, kj = bersih(p.kj, 120);
    $('i-judul').textContent = bersih(p.s, 80) || 'Faktur ' + bersih(p.f, 64);
    $('i-sub').textContent = [namaKertas(), rupiah(p.g), hariPendek(p.tgl)].filter(Boolean).join(' · ');
    $('i-tolak-judul').textContent = kj;
    $('i-tolak').hidden = !kj;
    $('kam-kertas').textContent = namaKertas();
  }
  function kotakFoto() {
    const w = $('i-foto'), anak = [], F = S.foto;
    if (S.olah) {
      const isi = el('div', 'slot-isi'), kepala = el('div', 'slot-kepala'), g = el('div', 'slot-gambar memuat');
      g.setAttribute('role', 'img');
      g.setAttribute('aria-label', 'Merapikan foto');
      kepala.append(el('b', '', 'Merapikan foto…'));
      isi.append(kepala, g);
      anak.push(isi);
    } else if (!F) {
      const b = el('button', 'slot-tombol');
      b.type = 'button';
      b.id = 'foto-invoice';
      b.append(ikon('kamera'), el('b', '', S.p.ad === '1' ? 'Foto ulang invoice' : 'Foto invoice'));
      b.addEventListener('click', () => { if (!b.disabled) mintaKamera(); });
      anak.push(b);
    } else {
      const isi = el('div', 'slot-isi'), kepala = el('div', 'slot-kepala'), g = el('div', 'slot-gambar'), img = el('img');
      kepala.append(el('b', '', 'Foto invoice'));
      img.alt = 'Foto invoice ' + namaKertas();
      img.src = F.url;
      g.append(img);
      isi.append(kepala, g);
      /* Foto ulang sesudah kiriman gagal: foto baru = idFoto + set baru (Coba kirim lagi tetap memakai foto dan id yang sama) */
      if (!S.sibuk && S.gagal) {
        const ak = el('div', 'slot-aksi'), fu = el('button', 'btn', 'Foto ulang');
        fu.type = 'button';
        fu.id = 'foto-ulang';
        fu.prepend(ikon('kamera'));
        fu.addEventListener('click', () => { if (!S.sibuk) mintaKamera(); });
        ak.append(fu);
        isi.append(ak);
      }
      anak.push(isi);
    }
    gantiIsi(w, 'slot cs-foto ' + (F || S.olah ? 'terisi' : 'kosong'), anak);
  }
  function layarInvoice(fokus) {
    isiKepala();
    kotakFoto();
    const hasil = $('i-hasil'), t = $('t-kirim');
    if (S.sibuk) {
      hasil.className = 'hasil tunggu';
      hasil.textContent = S.kabarKirim || 'Mengirim ke Portal…';
    } else if (S.gagal) {
      hasil.className = 'hasil gagal';
      hasil.textContent = S.gagal.teks;
    }
    hasil.hidden = !(S.sibuk || S.gagal);
    hasil.setAttribute('role', S.gagal && !S.sibuk ? 'alert' : 'status');
    t.hidden = !(S.gagal && S.gagal.ulang) || S.sibuk || !S.foto;
    $('i-ket').hidden = !!(S.foto || S.olah);
    if (S.layar !== 'invoice') { tampil('invoice'); window.scrollTo(0, 0); }
    if (fokus) {
      const f = (!t.hidden && t) || $('foto-ulang') || $('foto-invoice');
      if (f && f.focus) f.focus({preventScroll: true});
    }
  }
  function layarSelesai() {
    matikanKamera();
    $('s-sub').textContent = [bersih(S.p.s, 80), namaKertas()].filter(Boolean).join(' · ');
    tampil('selesai');
    window.scrollTo(0, 0);
    $('t-selesai-kembali').focus({preventScroll: true});
  }

  /* ---------- pop-up (gagal foto, waktu hampir habis) ---------- */
  let popKembali = null, popTindakan = null;
  function popup(kb, tindakan) {
    $('pop-judul').textContent = kb[0];
    $('pop-isi').textContent = kb[1];
    $('pop-tombol').textContent = kb[2];
    popTindakan = tindakan || null;
    popKembali = document.activeElement;
    $('pop').hidden = false;
    $('pop-tombol').focus();
  }
  function tutupPopup(jalankan) {
    if ($('pop').hidden) return;
    $('pop').hidden = true;
    const t = popTindakan;
    popTindakan = null;
    const e = popKembali;
    if (e && e.focus && document.contains(e) && !e.closest('[hidden]') && !e.disabled) e.focus({preventScroll: true});
    if (jalankan && t) t();
  }

  /* ---------- kembali ke Portal: tutup tab bila bisa, kalau tidak beri tahu caranya ---------- */
  function kePortal() {
    matikanKamera();
    tutupPopup(false);
    const dari = S.layar;
    try { window.close(); } catch (e) { /* peramban menolak menutup tab ini */ }
    setTimeout(() => {
      const ket = {invoice: 'i-tutup-ket', selesai: 's-tutup-ket', pesan: 'p-tutup-ket'}[S.layar === 'kamera' || S.layar === 'tolak' ? dari : S.layar];
      if (ket) $(ket).hidden = false;
    }, 300);
  }

  /* ---------- kamera (salinan cek-stok.js v1) + bingkai (kamera.js v5) ---------- */
  function ket(t, kabar) {
    const k = $('kam-ket');
    k.textContent = t;
    k.classList.toggle('kabar', !!(t && kabar));
  }
  function matikanKamera() {
    S.nomorKamera++;
    if (S.stream) S.stream.getTracks().forEach(t => t.stop());   // senter ikut mati bersama kamera
    S.stream = null;
    S.bisaFlash = false;
    $('kam-video').srcObject = null;
  }
  function letakKotak() {
    const b = $('kam-bidik'), k = $('kotak-bidik'), pd = $('kam-panduan');
    const W = b.clientWidth, H = b.clientHeight;
    if (!W || !H) return;
    const bk = BINGKAI[S.bingkai] || BINGKAI.mendatar;
    let w = W * LEBAR_BINGKAI, h = w / bk.rasio;
    if (h > H * bk.tinggiMaks) { h = H * bk.tinggiMaks; w = h * bk.rasio; }
    const top = Math.max(8, (H - h) / 2 - H * NAIK_BINGKAI);
    k.style.width = w + 'px';
    k.style.height = h + 'px';
    k.style.left = (W - w) / 2 + 'px';
    k.style.top = top + 'px';
    pd.style.top = Math.max(0, Math.min(top + h + 12, H - pd.offsetHeight - 8)) + 'px';
  }
  function tampilBingkai() {
    $('bingkai-mendatar').setAttribute('aria-pressed', String(S.bingkai === 'mendatar'));
    $('bingkai-tegak').setAttribute('aria-pressed', String(S.bingkai === 'tegak'));
    $('kam-petunjuk').textContent = BINGKAI[S.bingkai].petunjuk;
  }
  function pilihBingkai(nama) {
    if (nama !== 'mendatar' && nama !== 'tegak') return;          // daftar putih: hanya dua bentuk
    S.bingkai = nama;
    try { localStorage.setItem(KUNCI_BINGKAI, nama); } catch (e) { /* hanya kenyamanan: pilihan tetap berlaku di tab ini */ }
    tampilBingkai();
    letakKotak();
  }
  const ditolakSyarat = e => !!e && (e.name === 'OverconstrainedError' || e.name === 'ConstraintNotSatisfiedError');
  const hentikan = st => { try { st.getTracks().forEach(t => t.stop()); } catch (e) { /* sudah mati */ } };
  function mintaVideo(syarat, ukuran) {
    const v = Object.assign({}, syarat);
    if (ukuran) Object.assign(v, {width: {ideal: 3264}, height: {ideal: 2448}, aspectRatio: {ideal: 4 / 3}});
    return navigator.mediaDevices.getUserMedia({audio: false, video: v});
  }
  async function mintaArahIdeal(hadap) {
    try {
      return await mintaVideo({facingMode: {ideal: hadap}}, true);
    } catch (e) {
      if (!ditolakSyarat(e)) throw e;
      return mintaVideo({facingMode: {ideal: hadap}}, false);
    }
  }
  async function mintaArahPasti(hadap) {
    try { return await mintaVideo({facingMode: {exact: hadap}}, true); } catch (e) { if (!ditolakSyarat(e)) throw e; }
    try { return await mintaVideo({facingMode: {exact: hadap}}, false); } catch (e) { if (!ditolakSyarat(e)) throw e; }
    return null;
  }
  async function mintaKameraHP() {
    const hadap = S.hadap === 'user' ? 'user' : 'environment';
    const id = S.idKamera[hadap];
    if (id) {
      try { return await mintaVideo({deviceId: {exact: id}}, true); } catch (e) { if (!ditolakSyarat(e)) throw e; }
      try { return await mintaVideo({deviceId: {exact: id}}, false); } catch (e) { if (!ditolakSyarat(e)) throw e; }
      S.idKamera[hadap] = '';
    }
    if (S.putarDari) {
      const st = await mintaArahPasti(hadap);
      if (st) return st;
      return mintaArahIdeal(hadap);
    }
    const st = await mintaArahIdeal(hadap);
    /* diminta belakang, yang menyala kamera depan (Samsung A26, 20 Nov) → matikan, minta belakang secara pasti */
    if (hadap !== 'environment' || arahKamera(st.getVideoTracks()[0]) !== 'user') return st;
    hentikan(st);
    let lain = null;
    try { lain = await mintaArahPasti('environment'); } catch (e) { lain = null; }
    return lain || mintaArahIdeal(hadap);
  }
  /* Ketukan Foto invoice / Foto ulang. Sisa waktu halaman < 10 menit → minta buka lagi dari Portal SEBELUM memotret. */
  function mintaKamera() {
    if (S.sibuk || !S.p) return;
    if (sisaToken() < SISA_TOKEN_MIN) return popup(KABAR_HAMPIR, kePortal);
    return bukaKamera();
  }
  async function bukaKamera() {
    tutupPopup(false);
    matikanKamera();
    $('kam-flash').hidden = true;
    tampilPutar();
    tampilBingkai();
    tampil('kamera');
    const nomor = S.nomorKamera, rana = $('kam-rana');
    rana.disabled = true;
    ket('Menyalakan kamera…');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return kameraGagal('tanpa');
    let st;
    try {
      st = await mintaKameraHP();
    } catch (e) {
      if (nomor !== S.nomorKamera || S.layar !== 'kamera') return;
      if (S.putarDari) { putarGagal(); return; }
      S.pesanPutar = '';
      kameraGagal(e && e.name);
      return;
    }
    if (nomor !== S.nomorKamera || S.layar !== 'kamera' || document.hidden) { st.getTracks().forEach(t => t.stop()); return; }
    S.stream = st;
    const v = $('kam-video');
    v.srcObject = st;
    try { await v.play(); } catch (e) { /* video bisu tetap tampil walau play() ditolak */ }
    if (nomor !== S.nomorKamera) return;
    fokusTerus(st);
    pasangFlash(st, nomor);
    const dari = S.putarDari;
    S.putarDari = '';
    pasangPutar(st, nomor, dari);
    ketPutar();
    rana.disabled = false;
    tampilPutar();
    letakKotak();
  }
  function tutupKamera() {
    matikanKamera();
    layarInvoice(true);
  }
  function fokusTerus(st) {
    try {
      const tr = st.getVideoTracks()[0], c = tr && tr.getCapabilities ? tr.getCapabilities() : {};
      if (c.focusMode && c.focusMode.indexOf('continuous') >= 0) {
        tr.applyConstraints({advanced: [{focusMode: 'continuous'}]}).catch(() => {});
      }
    } catch (e) { /* tidak semua HP mendukung pengaturan fokus */ }
  }
  /* Flash = senter kamera. Nyala bawaan; pilihan admin diingat di HP dengan kunci sendiri (kamera-invoice-flash). */
  function bisaSenter(tr) {
    try { const c = tr && tr.getCapabilities ? tr.getCapabilities() : null; return !!c && c.torch === true; } catch (e) { return false; }
  }
  function setelSenter(tr, nyala) {
    try {
      const pr = tr.applyConstraints({advanced: [{torch: nyala}]});
      if (pr && pr.catch) pr.catch(() => {});
    } catch (e) { /* diam */ }
  }
  function pasangFlash(st, nomor) {
    const tr = st.getVideoTracks()[0];
    const pasang = () => {
      if (nomor !== S.nomorKamera || S.stream !== st || S.bisaFlash || !bisaSenter(tr)) return false;
      S.bisaFlash = true;
      tampilFlash();
      $('kam-flash').hidden = false;
      if (S.flash) setelSenter(tr, true);
      return true;
    };
    if (!pasang()) setTimeout(pasang, 600);
  }
  function tampilFlash() {
    const b = $('kam-flash');
    b.setAttribute('aria-pressed', String(S.flash));
    b.setAttribute('aria-label', S.flash ? 'Flash nyala' : 'Flash mati');
    b.classList.toggle('nyala', S.flash);
    b.querySelector('use').setAttribute('href', S.flash ? '#i-petir' : '#i-petir-mati');
  }
  function tombolFlash() {
    S.flash = !S.flash;
    try { localStorage.setItem(KUNCI_FLASH, S.flash ? '1' : '0'); } catch (e) { /* hanya kenyamanan */ }
    tampilFlash();
    const tr = S.stream && S.stream.getVideoTracks()[0];
    if (tr && S.bisaFlash) setelSenter(tr, S.flash);
  }
  const NAMA_ARAH = {user: 'Kamera depan', environment: 'Kamera belakang'};
  const arahLain = a => (a === 'user' ? 'environment' : 'user');
  function arahKamera(tr) {
    try { const a = tr && tr.getSettings ? tr.getSettings().facingMode : ''; return a === 'user' || a === 'environment' ? a : ''; } catch (e) { return ''; }
  }
  function pasangPutar(st, nomor, dari) {
    const arah = arahKamera(st.getVideoTracks()[0]);
    if (!arah) { S.bisaPutar = false; return tampilPutar(); }
    if (dari && arah === dari) {
      S.pesanPutar = NAMA_ARAH[arahLain(dari)] + ' belum bisa dipakai di HP ini.';
      S.bisaPutar = false;
      S.putarMati = true;
    }
    S.hadap = arah;
    try { const id = st.getVideoTracks()[0].getSettings().deviceId; if (id) S.idKamera[arah] = String(id); } catch (e) { /* tanpa id */ }
    if (S.bisaPutar || (dari && arah === dari)) return tampilPutar();
    const md = navigator.mediaDevices;
    if (!md || typeof md.enumerateDevices !== 'function') return tampilPutar();
    md.enumerateDevices().then(d => {
      if (nomor !== S.nomorKamera || S.stream !== st) return;
      S.bisaPutar = !S.putarMati && Array.isArray(d) && d.filter(x => x && x.kind === 'videoinput').length >= 2;
      tampilPutar();
    }, () => { /* tanpa daftar kamera = tanpa tombol */ });
  }
  function tampilPutar() {
    const b = $('kam-putar');
    b.hidden = !S.bisaPutar;
    b.disabled = !S.stream || !!S.putarDari;
    b.setAttribute('aria-label', 'Putar ke ' + NAMA_ARAH[arahLain(S.hadap)].toLowerCase());
  }
  function tombolPutar() {
    if (!S.bisaPutar || !S.stream || S.putarDari || S.layar !== 'kamera') return;
    S.putarDari = S.hadap;
    S.hadap = arahLain(S.hadap);
    matikanKamera();
    bukaKamera();
  }
  function putarGagal() {
    const gagal = S.hadap;
    S.hadap = S.putarDari;
    S.putarDari = '';
    S.pesanPutar = NAMA_ARAH[gagal] + ' belum bisa dibuka.';
    bukaKamera();
  }
  function ketPutar() {
    const t = S.pesanPutar;
    S.pesanPutar = '';
    clearTimeout(S.jamPutar);
    ket(t, true);
    if (t) S.jamPutar = setTimeout(() => { if ($('kam-ket').textContent === t) ket(''); }, UJI.pesanPutar || 2500);
  }
  /* Kamera gagal: jalan keluarnya kembali ke Portal, lalu Kamera tidak terbuka? (kamera bawaan HP) di sana. Halaman ini
     sendiri tidak punya input file. */
  function kameraGagal(nama) {
    matikanKamera();
    const ditolak = nama === 'NotAllowedError' || nama === 'SecurityError';
    $('tolak-judul').textContent = ditolak || nama === 'tanpa' ? 'Kamera belum bisa dibuka' : 'Kamera belum menyala';
    $('tolak-isi').textContent = nama === 'tanpa'
      ? 'Peramban ini belum bisa membuka kamera. Kembali ke Portal, lalu pakai kamera bawaan HP.'
      : ditolak
        ? 'HP menolak kamera. Izinkan kamera untuk halaman ini, lalu tekan Coba nyalakan kamera lagi.'
        : 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu tekan Coba nyalakan kamera lagi.';
    $('tolak-sub').textContent = namaKertas();
    tampil('tolak');
    $('t-coba-kamera').focus({preventScroll: true});
  }

  /* ---------- foto: isi bingkai, perkecil, JPEG ≤ 330 KB (aturan kamera.js) ---------- */
  function potong(src, sx, sy, sw, sh, skala) {
    const k = skala || Math.min(1, SISI_MAKS / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k));
    c.height = Math.max(1, Math.round(sh * k));
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }
  function keBlob(c, q) {
    return new Promise((res, rej) => {
      try { c.toBlob(b => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', q); } catch (e) { rej(e); }
    });
  }
  async function jadikanJpeg(c) {
    for (let putaran = 0; ; putaran++) {
      let q = 0.8, b = await keBlob(c, q);
      while (b.size > BITA_MAKS && q > 0.45) { q = Math.round((q - 0.08) * 100) / 100; b = await keBlob(c, q); }
      if (b.type !== 'image/jpeg') throw new Error('jpeg');
      if (b.size <= BITA_MAKS) return {blob: b, w: c.width, h: c.height};
      if (putaran >= 4) throw new Error('besar');     // tidak pernah dikirim melebihi 330 KB
      c = potong(c, 0, 0, c.width, c.height, 0.8);
    }
  }
  function blobKeDataUrl(b) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => (typeof r.result === 'string' && r.result.indexOf(AWALAN_JPEG) === 0 ? res(r.result) : rej(new Error('jpeg')));
      r.onerror = () => rej(r.error || new Error('baca'));
      r.readAsDataURL(b);
    });
  }
  function jepret() {
    const v = $('kam-video'), b = $('kam-bidik'), k = $('kotak-bidik');
    const vw = v.videoWidth, vh = v.videoHeight, W = b.clientWidth, H = b.clientHeight;
    if (!S.stream || !vw || !vh || !W || !H) return;
    $('kam-rana').disabled = true;
    /* video tampil dengan object-fit: cover: petakan bingkai di layar ke piksel video (kamera.js jepret) */
    const s = Math.max(W / vw, H / vh), ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
    const sx = Math.max(0, (k.offsetLeft - ox) / s), sy = Math.max(0, (k.offsetTop - oy) / s);
    const sw = Math.min(k.offsetWidth / s, vw - sx), sh = Math.min(k.offsetHeight / s, vh - sy);
    let c = null;
    try { c = potong(v, sx, sy, sw, sh); } catch (e) { c = null; }
    matikanKamera();
    if (!c) return gagalFoto();
    olahFoto(c);
  }
  function gagalFoto() {
    matikanKamera();
    layarInvoice(false);
    popup(['Foto belum terbaca', 'Coba foto lagi.', 'Foto lagi'], () => mintaKamera());
  }
  async function olahFoto(c) {
    const nomor = ++S.nomorFoto;
    S.olah = nomor;
    S.foto = null;
    S.gagal = null;
    layarInvoice(false);
    let hasil = null;
    try {
      const j = await jadikanJpeg(c), url = await blobKeDataUrl(j.blob);
      hasil = {url, w: j.w, h: j.h};
    } catch (e) { hasil = null; }
    c.width = c.height = 0;
    if (S.olah !== nomor) return;
    S.olah = 0;
    if (!hasil) return gagalFoto();
    /* foto baru = idFoto dan set baru (server: tiap foto invoice = set baru, foto ulang mengganti yang lama) */
    S.foto = Object.assign(hasil, {idFoto: idAcak(), idSet: idAcak()});
    kirim();
  }

  /* ---------- kirim ke Portal (kirimSekali cek-stok.js) ---------- */
  function kirimSekali(badan, batasJawab) {
    return new Promise((res, rej) => {
      let x, jam = 0, beres = false;
      const akhir = (galat, j) => {
        if (beres) return;
        beres = true;
        clearTimeout(jam);
        window.removeEventListener('offline', putus);
        if (galat) rej(galat); else res(j);
      };
      const putus = () => { try { x.abort(); } catch (e) { /* diam */ } akhir(new Error('putus')); };
      const pasang = ms => { clearTimeout(jam); jam = setTimeout(putus, ms); };
      try {
        x = new XMLHttpRequest();
        x.open('POST', S.p.api, true);
        x.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
      } catch (e) { return akhir(e); }
      x.onreadystatechange = () => { if (x.readyState >= 2 && x.readyState < 4) pasang(BATAS_DIAM); };
      x.onprogress = () => pasang(BATAS_DIAM);
      x.onload = () => {
        let j = null;
        try { j = JSON.parse(x.responseText); } catch (e) { j = null; }
        akhir(null, j && typeof j === 'object' ? j : {ok: false, kode: 'gagal'});
      };
      x.onerror = () => akhir(new Error('putus'));
      x.onabort = () => akhir(new Error('putus'));
      window.addEventListener('offline', putus);
      pasang((batasJawab || BATAS_JAWAB) + Math.ceil(badan.length * 1000 / LAJU_MIN));
      try { x.send(badan); } catch (e) { akhir(e); }
    });
  }
  async function kirimBerulang(badan, kabarUlang) {
    let akhir = {jaringan: true};
    for (let i = 0; i <= JEDA_ULANG.length; i++) {
      if (i > 0) {
        if (kabarUlang) kabarUlang(akhir.jaringan);
        await tunggu(JEDA_ULANG[i - 1]);
      }
      let j;
      try { j = await kirimSekali(badan); } catch (e) { akhir = {jaringan: true}; continue; }
      if (j.ok === true) return {ok: true, j};
      akhir = {kode: String(j.kode || 'gagal'), pesan: pesanPortal(j), j};
      if (!KODE_ULANG.has(akhir.kode)) break;
    }
    return akhir;
  }
  async function kirim() {
    const F = S.foto, p = S.p;
    if (!F || S.sibuk || !p) return;
    const badan = JSON.stringify({jenis: 'nota-foto', t: p.t, idOutlet: p.o, idFoto: F.idFoto, idSet: F.idSet, mode: 'invoice',
      hal: '', faktur: p.f, tanggal: p.tgl, foto: F.url, w: F.w, h: F.h, sumber: 'kamera'});
    S.sibuk = true;
    S.kabarKirim = '';
    S.gagal = null;
    layarInvoice(false);
    const r = await kirimBerulang(badan, jaringan => {
      S.kabarKirim = jaringan ? 'Sinyal lemah, mencoba lagi…' : 'Portal sedang sibuk, mencoba lagi…';
      if (S.layar === 'invoice') layarInvoice(false);
    });
    if (S.p !== p || S.foto !== F) return;                        // halaman sudah dibuka ulang dari Portal
    S.sibuk = false;
    S.kabarKirim = '';
    if (r.ok && r.j.idFoto === F.idFoto) return berhasil();
    if (r.ok) r.kode = 'belum-pasti';                             // ok untuk foto lain: belum pasti, kirim lagi yang sama
    gagalKirim(r);
  }
  function berhasil() {
    S.foto = null;
    S.gagal = null;
    hapusSesi();                                                  // halaman ini selesai: muat ulang = buka lagi dari Portal
    layarSelesai();
  }
  /* isian: masalah FOTO (tidak terbaca, terlalu besar) = foto ulang; selain itu (faktur tidak menunggu invoice, sudah dicek,
     terlalu sering dikirim, kiriman tidak lengkap) foto ulang pun ditolak lagi, jadi layar pesan dengan kalimat Portal. */
  const isianFoto = s => /^(Foto|Ukuran foto) /.test(s);
  function gagalKirim(r) {
    if (r.jaringan) {
      S.gagal = {ulang: true, teks: KABAR.jaringan[1]};
    } else if (KODE_BERHENTI.has(r.kode)) {
      const kb = KABAR[r.kode];
      return layarPesan(kb[0], r.pesan || kb[1]);
    } else if (r.kode === 'isian') {
      if (r.pesan && !isianFoto(r.pesan)) return layarPesan(KABAR.isian[0], r.pesan);
      S.gagal = {ulang: false, teks: r.pesan || KABAR.isian[1]};
    } else {
      S.gagal = {ulang: true, teks: r.pesan || (KABAR[r.kode] || KABAR.gagal)[1]};
    }
    if (S.layar === 'invoice') layarInvoice(true);
  }

  /* ---------- periksa token begitu halaman dibuka (nota-token, kamera.js periksaToken) ----------
     Hanya jawaban token/sesi/akses/lihat yang membuat halaman berhenti, dan hanya selama belum ada foto yang dikirim.
     Sinyal putus = diam: kirimannya nanti melaporkan hasilnya sendiri. */
  async function periksaToken() {
    const nomor = ++S.nomorPeriksa, p = S.p;
    let j = null;
    try { j = await kirimSekali(JSON.stringify({jenis: 'nota-token', t: p.t, idOutlet: p.o}), BATAS_PERIKSA); } catch (e) { j = null; }
    if (nomor !== S.nomorPeriksa || S.p !== p || !j) return;
    if (j.ok === true) { catatJam(j.sampai, j.kini); return; }
    const kode = String(j.kode || '');
    if (!KODE_BERHENTI.has(kode) || S.sibuk || S.foto || S.olah || ['invoice', 'kamera', 'tolak'].indexOf(S.layar) < 0) return;
    const kb = KABAR[kode];
    layarPesan(kb[0], kb[1]);
  }

  /* ---------- mulai ---------- */
  function mulai() {
    let p = null;
    if (location.hash.length > 1) {
      p = bacaFragmen(location.hash);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* biarkan */ }
      if (!p) hapusSesi();
    } else {
      p = bacaSesi();
    }
    matikanKamera();
    tutupPopup(false);
    S.nomorPeriksa++;
    S.nomorFoto++;
    S.sibuk = false;
    S.foto = null;
    S.olah = 0;
    S.gagal = null;
    S.sisaToken = null;
    S.jamPortal = null;
    if (!p) {
      S.p = null;
      return layarPesan('Buka dari Portal', 'Halaman ini dibuka dari Portal Asia Group: Laporan Supply Chain, tab Invoice, tombol Foto invoice.');
    }
    S.p = p;
    try { S.flash = localStorage.getItem(KUNCI_FLASH) !== '0'; } catch (e) { S.flash = true; }
    try { S.bingkai = localStorage.getItem(KUNCI_BINGKAI) === 'tegak' ? 'tegak' : 'mendatar'; } catch (e) { S.bingkai = 'mendatar'; }
    simpanSesi();
    layarInvoice(true);
    periksaToken();
  }
  function muatHuruf() {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(l);
  }

  $('kam-rana').addEventListener('click', jepret);
  $('kam-tutup').addEventListener('click', tutupKamera);
  $('kam-flash').addEventListener('click', tombolFlash);
  $('kam-putar').addEventListener('click', tombolPutar);
  $('bingkai-mendatar').addEventListener('click', () => pilihBingkai('mendatar'));
  $('bingkai-tegak').addEventListener('click', () => pilihBingkai('tegak'));
  $('t-tolak-kembali').addEventListener('click', () => layarInvoice(true));
  $('t-coba-kamera').addEventListener('click', () => { if (S.p) bukaKamera(); });
  $('t-kirim').addEventListener('click', () => { if (!S.sibuk && S.foto && S.gagal && S.gagal.ulang) kirim(); });
  ['i-kembali', 't-selesai-kembali', 't-pesan-kembali'].forEach(id => $(id).addEventListener('click', kePortal));
  $('pop-tombol').addEventListener('click', () => tutupPopup(true));
  document.addEventListener('keydown', e => {
    if ($('pop').hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); tutupPopup(false); } else if (e.key === 'Tab') { e.preventDefault(); $('pop-tombol').focus(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (S.stream || S.layar === 'kamera') matikanKamera(); } else if (S.layar === 'kamera' && !S.stream) bukaKamera();
  });
  window.addEventListener('pagehide', matikanKamera);
  window.addEventListener('pageshow', e => { if (e.persisted && S.layar === 'kamera' && !S.stream) bukaKamera(); });
  window.addEventListener('resize', letakKotak);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => letakKotak()).observe($('kam-bidik'));
  /* Peringatan tutup: kiriman sedang berjalan, atau foto yang belum terkirim (foto hanya di memori halaman ini). */
  window.addEventListener('beforeunload', e => {
    if (S.sibuk || S.foto || S.olah) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('hashchange', () => { if (location.hash.length > 1 && !S.sibuk) mulai(); });

  try { window.opener = null; } catch (e) { /* tidak ada jendela pembuka */ }
  mulai();
  setTimeout(muatHuruf, 0);
})();
