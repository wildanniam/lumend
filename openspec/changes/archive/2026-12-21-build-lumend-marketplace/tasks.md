# Rencana implementasi Lumend

21 Desember 2026 · [Proposal](proposal.md) · [Desain](design.md) · [Pasar](specs/marketplace/spec.md) · [Penyelesaian](specs/loan-settlement/spec.md) · [Data](specs/indexed-data/spec.md) · [Wallet](specs/wallet-experience/spec.md) · [Bukti](specs/judge-verification/spec.md)

Semua tugas di bawah adalah rencana implementasi. Uji integrasi sebelum 3.5 memakai lingkungan lokal dan fixture berlabel. Bukti transaksi Lumend di Testnet dimulai setelah deployment. Centang setelah kriteria terpenuhi dan bukti tersedia. ID mengacu pada persyaratan di atas. Bila perilaku berubah, perbarui spesifikasi dahulu. Bedakan hasil lokal, kegagalan terkontrol dan transaksi Testnet. Jangan menyimpan kunci atau seed dalam bukti.

## 1. Batas bersama

- [x] 1.1 Tetapkan antarmuka bersama dan lingkungan uji. MKT-01, MKT-05, SET-02, EVT-01, API-01
  - Depends · Mulai di repo implementasi saat ada arahan pengembangan. Ikuti workflow issue dan branch yang berlaku.
  - Scope · Periksa kompatibilitas CLI, SDK, Node dan jaringan. Tetapkan skema manifest, otorisasi, satuan, tipe ABI, payload event serta pemetaan error. Siapkan matriks uji.
  - Acceptance · Contoh 1.000 / 80 / 82 dan 100 / 8 / 8,20 memberi hasil sama di Rust dan TypeScript. ID besar dan nilai uang dapat dikirim sebagai string tanpa kehilangan presisi.
  - Evidence · Versi terkunci, contoh manifest tanpa rahasia, tabel konversi dan tes tipe bersama.
- [x] 1.2 Periksa dua akun Stellar klasik. UX-03, DEMO-01
  - Depends · 1.1
  - Scope · Wallet desktop, passphrase, jaringan, ID kedua aset, issuer USDC, trustline, reserve dan biaya.
  - Acceptance · Dua akun independen dapat membaca saldo. Salah jaringan, saldo tidak cukup dan trustline bermasalah memberi petunjuk pemulihan.
  - Evidence · Hasil preflight dua akun uji, identitas aset dan batas lingkungan.
  - Batas bukti · Pembacaan dua alamat publik Testnet melalui CLI dan browser. Kepemilikan akun, persetujuan ekstensi Varial dan tanda tangan pengguna belum diuji.

## 2. Soroban dan sinkronisasi

- [x] 2.1 Bangun dua profil dan jalur penawaran berdana. MKT-01, MKT-02, MKT-04, MKT-05, EVT-01
  - Depends · 1.1
  - Scope · Konstruktor, penyimpanan, konfigurasi baca, ID, tawaran USDC, penerimaan atomik dan event.
  - Acceptance · Uji 7/14/30 hari di Standard dan 7/14/30 menit di Accelerated. Hanya tenor yang berubah. Tolak profil cepat di luar Testnet, perubahan konfigurasi, tenor lain, signer salah dan self-match. Dua peminjam bersaing hanya satu menang.
  - Evidence · Uji kedua profil, masa pajang dari ledger posting, alokasi ID tanpa celah, ID lokal sama, pohon otorisasi dan saldo ketika transfer berhasil atau gagal.
- [x] 2.2 Tambahkan permintaan berjaminan, pembatalan dan refund. MKT-01, MKT-02, MKT-03, MKT-04, EVT-01
  - Depends · 2.1
  - Scope · Setoran XLM, pendanaan saat peminjam offline, pembatalan dan pengembalian deposit kedua sisi.
  - Acceptance · Satu penerimaan mencairkan dana tanpa tanda tangan ulang. Trustline hilang, penuh atau dibekukan membatalkan pencairan. Hanya pembuat mengambil kembali deposit yang sah sekali.
  - Evidence · Uji dua lender, cancel bersamaan dengan accept, batas expiresAt, refund gagal lalu pulih.
- [x] 2.3 Terapkan pembayaran parsial. SET-01, SET-02, EVT-01
  - Depends · 2.1
  - Scope · Preview dan eksekusi berbagi rumus integer serta validasi waktu ledger dan expectedPaid.
  - Acceptance · Dua kali 20,50 setara 41. Tiga cicilan yang membagi 1 XLM menjadi tiga tidak menyisakan unit. Tolak angka ekstrem, hasil nol, data usang dan kegagalan pelepasan tanpa memindahkan dana.
  - Evidence · Tabel uji batas, hasil pengujian berbasis properti dengan seed yang dapat diulang dan perbandingan preview dengan eksekusi.
- [x] 2.4 Terapkan hak lender dan ketahanan penyimpanan. SET-01, SET-03, SET-04, SET-05, EVT-01
  - Depends · 2.2, 2.3
  - Scope · Penarikan USDC, klaim sisa XLM, perpanjangan TTL posisi, kode dan instance, pemulihan arsip.
  - Acceptance · Uji satu detik sebelum, tepat saat dan sesudah dueAt pada kedua profil. Urutan klaim dan tarik tidak mengubah hasil. Pemulihan mempertahankan tenggat, refund, kredit dan ID.
  - Evidence · Saldo dua posisi berselang, trustline hilang lalu pulih, pembuktian tanpa klaim ganda, batas TTL dan uji pemulihan.
- [x] 2.5 Verifikasi ABI dan event seluruh mutasi. EVT-01, MKT-05, SET-04
  - Depends · 2.4
  - Scope · Bangun Wasm, hasilkan binding dari ABI dan dekode contoh event setiap mutasi dengan kode pembaca TypeScript.
  - Acceptance · Setiap perubahan posisi sukses punya satu event versi dikenal. Baca, simulasi, kegagalan dan waktu berlalu tidak menghasilkan mutasi terkonfirmasi. Rekonstruksi per revisi sama dengan hasil baca posisi.
  - Evidence · Hash artefak, tipe hasil generate, contoh XDR dan tes lintas Rust dan TypeScript.
  - Batas bukti 2.1–2.5 · `pnpm check` menjalankan uji native, Wasm dan pembacaan XDR di host Soroban lokal dengan akun dan ledger terkontrol. Uji RPC, tanda tangan wallet dan deployment Testnet tetap terpisah.
- [x] 2.6 Buat penyimpanan PostgreSQL. IDX-01, IDX-02, OPS-01
  - Depends · 1.1
  - Scope · Migrasi events, positions dan sync_state, kunci unik per deployment, indeks pasar dan alamat, role web dan worker.
  - Acceptance · Migrasi berjalan di database kosong. Dua deployment dapat menyimpan ID lokal yang sama. Tolak duplikasi dan nilai tidak valid. Web tidak bisa menulis.
  - Evidence · Hasil migrasi, uji hak akses dan batas angka.
- [x] 2.7 Implementasikan worker event. EVT-01, IDX-01
  - Depends · 2.5, 2.6
  - Scope · Baca dari ledger deployment, urutkan event, simpan bukti, posisi dan checkpoint lengkap dalam satu transaksi. Pisahkan stream kedua profil.
  - Acceptance · Halaman kosong atau pendek, dua event satu hash, replay, versi asing dan restart sebelum commit tidak menghilangkan atau menggandakan pembayaran. Ledger kosong tetap memperbarui waktu terproses.
  - Evidence · Log rentang, cursor dan checkpoint, pemeriksaan hasil SQL terhadap fixture kontrak sebelum dan setelah restart.
- [x] 2.8 Pulihkan ketertinggalan dan riwayat parsial. IDX-02, IDX-01, SET-05, OPS-01
  - Depends · 2.7
  - Scope · Deteksi kehilangan retensi, rekonsiliasi per ID, tangani arsip, perubahan provider, versi data dan reset jaringan.
  - Acceptance · Snapshot baru tahan replay lama. Tampilkan celah riwayat dan posisi yang belum pulih. Setelah catch-up, saldo aktual cocok dengan kontrak dan riwayat deployment lama tetap terpisah.
  - Evidence · Uji gangguan terkontrol, catatan rentang hilang, saldo sebelum dan sesudah serta hasil perbandingan per ID.

## 3. Aplikasi dan operasi

- [x] 3.1 Buat API baca dengan PostgreSQL. API-01, READ-01, IDX-02
  - Depends · 2.8
  - Scope · Route handlers market, positions, activity dan health. Sertakan konteks deployment, ledger, usia data dan cakupan riwayat.
  - Acceptance · Cursor valid melewati halaman terfilter, cursor silang ditolak. Hak berubah tepat waktu tanpa event bisnis. Respons membedakan kosong, usang, tidak tersedia dan riwayat parsial.
  - Evidence · Tes respons, paginasi, filter alamat dua peran, data lama dan kasus provider tidak terjangkau.
- [x] 3.2 Bangun dashboard sederhana dan pasar dua arah. UX-01, UX-02, UX-03, MKT-01, MKT-02, MKT-03, MKT-04, MKT-05
  - Depends · 1.2, 3.1
  - Scope · Overview, Borrow, Lend, contoh tanpa wallet, review, simulasi, posting, menerima, batal dan refund.
  - Acceptance · Satu wallet dapat memakai dua sisi di posisi berbeda. Profil, risiko offline, nominal, unit tenor dan biaya jelas. Contoh tidak dapat diterima sebagai transaksi asli.
  - Evidence · Rekaman pasar kosong dan terisi, kedua profil, ganti akun, penolakan tanda tangan dan tawaran yang baru diambil pihak lain.
- [x] 3.3 Selesaikan detail posisi dan pemulihan transaksi. UX-02, UX-03, READ-01, SET-01, SET-02, SET-03, SET-04, API-01
  - Depends · 3.2
  - Scope · My activity, pembayaran, hak tarik dan klaim, tanda terima, status pending per hash dan jalur baca langsung jika indexer tertinggal.
  - Acceptance · Dua tab, refresh saat pending, respons hilang dan pergantian profil tidak memicu pembayaran kedua atau sukses palsu. Transaksi yang sudah terkonfirmasi tidak ditimpa snapshot lama. Tanpa RPC, hanya data lama berlabel yang tersedia.
  - Evidence · Rekaman keadaan antara, pemeriksaan keyboard, desktop dan 390 px, network dan console, hash dan perubahan saldo.
- [x] 3.4 Siapkan layanan dan uji pemulihan. OPS-01, IDX-02, API-01
  - Depends · 3.1
  - Scope · Konfigurasi Vercel, systemd user di VPS, HTTPS, Supabase dengan TLS dan role terbatas, kesiapan layanan, log aman, pemantauan worker dan TTL, cadangan terpisah serta pemilihan provider.
  - Acceptance · Restart mempertahankan data. Restore terisolasi diikuti pengejaran ledger menghasilkan saldo yang sama. Provider salah atau tertinggal tidak menurunkan checkpoint.
  - Evidence · Uji health, restart, restore dan pergantian provider. Catat lingkungan dan keterbatasan setiap layanan.
  - Hasil · Vercel dan worker non-root aktif. Setelah restart, kedua checkpoint maju dari 6369043 ke 6369044 tanpa perubahan 10 event. Restore cadangan ledger 6368868 ke database lokal mengejar 6369046. Semua posisi, saldo dan hash cocok dengan Supabase dan Testnet. Gangguan, jaringan salah dan provider tertinggal disimulasikan lokal. Pemulihan memakai koneksi baru ke endpoint Testnet yang sama.
- [x] 3.5 Pasang dan verifikasi dua instance Testnet. MKT-05, IDX-01, OPS-01, DEMO-01
  - Depends · 1.2, 2.5, 3.3, 3.4. Jalankan ketika deployment Testnet diizinkan.
  - Scope · Gunakan satu Wasm. Catat dua identitas deployment, periksa konfigurasi on-chain dan jalankan worker dari ledger masing-masing.
  - Acceptance · Hash Wasm cocok, contract ID berbeda, unit tepat, aset benar, indexer mengejar kepala jaringan. UI menolak manifest yang tertukar.
  - Evidence · Manifest tanpa rahasia, tautan deployment, hasil baca profil dan checkpoint awal.
  - Hasil · [Dua deployment](../../../../docs/testnet-deployments.json) pada ledger 6368839 dan 6368840 memakai Wasm sama dengan waktu 86400 dan 60 detik per unit. Pemeriksaan on-chain dan TTL lulus. Kedua checkpoint siap di 6368859 dan terus maju. Uji manifest tertukar memakai fixture.

## 4. Demo dan bukti Full Orbit

- [x] 4.1 Jalankan dua perjalanan Testnet. DEMO-01, DEMO-02, SET-04, UX-03
  - Depends · 3.5
  - Scope · A dari penawaran Standard 30 hari hingga lunas dini. B dari permintaan Accelerated 7 menit hingga klaim. Gunakan 100 XLM, pokok 8 USDC dan bunga 0,20 per posisi. Sertakan satu kegagalan yang dapat dipulihkan.
  - Acceptance · A mengembalikan 50 XLM dua kali dan lender menarik 8,20 USDC. B melepaskan 50 XLM saat bayar 4,10, lender mengklaim sisa 50 XLM mulai detik ke-420 lalu menarik 4,10. Tidak ada klaim ganda.
  - Evidence · Hash, ID, profil, waktu ledger, otorisasi, saldo dan biaya. Labeli waktu yang dipotong dan kegagalan yang disimulasikan.
  - Hasil · [Bukti dua posisi dan sepuluh transaksi](../../../../docs/testnet-rehearsal.md#verified-on-21-december-2026). Penandatanganan memakai akun CLI khusus Testnet. Simulasi penolakan terjadi sebelum penandatanganan. Klaim pada 16:00:47 UTC terjadi 20 detik setelah tenggat. Simulasi terlalu dini dan klaim ulang ditolak.
- [x] 4.2 Uji pemahaman dan penerimaan syarat. DEMO-02, UX-02
  - Depends · 3.2
  - Scope · Tunjukkan akad identik di kedua sisi. Uji pemahaman saat harga jatuh, setelah membayar separuh dan ketika telat.
  - Acceptance · Catat keberatan terhadap biaya dan kesediaan mengunci dana. Bila belum ada responden, tandai belum tervalidasi.
  - Evidence · [Ketentuan kedua sisi dan batas validasi](../../../../docs/testnet-rehearsal.md#compare-terms-with-no-wallet). Tampilan kedua sisi diuji lokal. Belum ada responden. Pemahaman dan kesediaan pengguna belum tervalidasi. Jangan menghubungi pihak luar tanpa persetujuan.
- [x] 4.3 Verifikasi checkout bersih dan bukti juri. DEMO-01, DEMO-02
  - Depends · 4.1, 4.2
  - Scope · Validasi OpenSpec, lint, build, tes, petunjuk menjalankan, contoh konfigurasi aman dan bukti tanpa wallet.
  - Acceptance · Orang lain dapat menjalankan aplikasi dari nol dan membedakan Testnet, replay, contoh dan hal yang belum selesai.
  - Evidence · Revisi teruji, perintah, hasil, hambatan dan status tiap skenario. Arsipkan perubahan setelah implementasi diverifikasi. Publikasi tetap tindakan terpisah.
  - Hasil · Checkout bersih `0dd4f7c` lulus `pnpm check`, uji dua tab dan pembandingan syarat. Di Vercel, dua halaman posisi tanpa wallet pada lebar 1440 dan 390 px menampilkan saldo dan sepuluh tautan sesuai transaksi. [Cara memeriksa bukti](../../../../docs/testnet-rehearsal.md#recheck-the-evidence) menyertakan manifest dan hash. Penolakan wallet di browser diuji dengan simulasi. Tanda tangan ekstensi dan minat pengguna belum diuji.
