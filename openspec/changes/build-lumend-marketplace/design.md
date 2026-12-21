# Lumend · Alur produk dan rancangan teknis

> **Liquidation-free lending on Stellar**\
> Spesifikasi 21 Desember 2026 · [Keputusan dan batas](proposal.md) · [Uji dan urutan kerja](tasks.md)

## Context

Dua pengguna, satu transaksi pencairan. Sari butuh USDC dan punya XLM. Budi punya USDC dan memilih jumlah yang bersedia ia pertaruhkan terhadap XLM. Keduanya boleh mulai. Yang terlihat sebagai “pinjaman aktif” dimulai ketika pihak kedua menerima syarat dan transaksi pencairan berhasil di Stellar. Permintaan, penawaran, pinjaman dan bukti pembayaran mempunyai arti yang berbeda.

## Goals / Non-Goals

**Target pengalaman.** Dalam satu sesi, orang yang belum punya dompet bisa mencoba hitungan. Orang yang punya dompet bisa mengecek syarat, membuat atau mengambil tawaran, mengikuti status, dan menuntaskan hak masing-masing. Gunakan English untuk antarmuka, termasuk label Testnet. Seluruh contoh dan sketsa berikut adalah rancangan.

**Batas versi hackathon.** Satu pasangan aset, satu lender dan satu borrower per pinjaman, tanpa cicilan terjadwal. Biaya USDC tetap, termasuk bila lunas lebih awal. Tanpa lelang, pooling, tawar-menawar, pencocokan otomatis, penjualan jaminan, oracle atau penarikan oleh admin. Jika ada beda syarat, buat tawaran lain. Risiko turunnya harga ditanggung lender pada bagian yang belum ditebus.

## Decisions

**Ekonomi dikunci Wildan.** Pembuat permintaan maupun tawaran memilih pokok USDC, jumlah XLM dan bunga tetap untuk 7, 14 atau 30 hari. Tampilkan persentase per tenor, bunga dalam USDC dan total tebus sebelum pihak mana pun menyetujui. Contoh 80 USDC dengan bunga 2,5% untuk 30 hari berarti bunga 2 USDC dan total 82 USDC. Kontrak menyimpan jumlah aset yang disepakati. LTV dihitung dari pokok dibagi nilai jaminan pada harga acuan yang dicantumkan. Jika harga hanya contoh, tandai sebagai ilustrasi. Perubahan harga tidak mengubah akad atau memicu penjualan.

### 1 · Dari membuka web sampai uang berpindah

| Momen | Sari · Borrower | Budi · Lender |
| --- | --- | --- |
| Pertama kali | Pilih **Borrow USDC**. Lihat berapa yang diterima, berapa XLM harus dikunci, total tebus dan tenor. Coba pratinjau pembayaran. | Pilih **Lend USDC**. Lihat permintaan terbuka atau buat penawaran. Coba skenario lunas dan nilai XLM saat gagal tebus. |
| Memasang syarat | **Post request** mengunci 1.000 XLM dan menyetujui di muka pinjaman 80 USDC dengan total tebus 82 dalam 30 hari. | **Fund offer** menyetor 80 USDC untuk tawaran publik dengan syarat yang sama. |
| Sebelum tanda tangan | Periksa XLM yang dapat dibelanjakan dan kemampuan menerima USDC. Tampilkan bahwa pencairan dan tenor dapat dimulai saat offline. | Periksa 80 USDC, biaya jaringan, waktu tunggu bila memasang tawaran dan risiko jika XLM turun. |
| Menunggu | Lihat waktu tersisa untuk permintaan, batalkan sebelum didanai atau tarik XLM setelah batal atau kedaluwarsa. | Lihat waktu tersisa untuk tawaran, batalkan sebelum diambil atau tarik USDC setelah batal atau kedaluwarsa. |
| Pihak kedua menerima | Jika Budi memulai, **Lock 1,000 XLM & borrow 80 USDC**. Jika Sari memulai, dana masuk ketika Budi mendanai permintaannya. | Jika Sari memulai, **Fund request** langsung mencairkan dana. Jika Budi memulai, pencairan terjadi saat Sari mengambil tawaran. |
| Pembayaran | Ubah nominal atau pilih 25%, 50% atau Max dari sisa. Bayar 41. Cek +500 XLM, sisa 41 USDC dan 500 XLM terkunci. | Lihat **41 USDC available**. **Withdraw USDC** memindahkannya ke dompet, tanpa menunggu lunas. |
| Lunas | Bayar sisa 41 sebelum tenggat. Kembali menerima 500 XLM. Status **Repaid**, saldo terutang nol. | Bisa menarik sisa 41 atau seluruh 82 jika belum pernah menarik. Simpan bukti penyelesaian. |
| Lewat tenggat setelah separuh | Status **Repayment period ended**. XLM yang sudah kembali tetap milik Sari. Tampilkan 500 XLM tersisa sebagai hak Budi. | **Claim 500 XLM**. Jika 41 USDC belum ditarik, hak itu tetap ada. Selesai setelah kedua aset yang menjadi hak Budi telah diterima. |

**Masuk kembali.** Overview menampilkan pencairan, waktu mulai, tenggat dan tindakan berikutnya. Riwayat tersedia di My activity. Peran mengikuti posisi. Satu alamat bisa meminjam dan mendanai posisi yang berbeda. Ketika alamat berubah, ganti semua aksi dan angka privat yang terkait alamat lama. Data on-chain tetap publik.

### 2 · Dua titik masuk, satu jalur akhir

```text
Budi setor 80 USDC → Sari ambil tawaran dan kunci 1.000 XLM ─┐
Sari kunci 1.000 XLM → Budi danai permintaan dengan 80 USDC ─┘
                               ↓
               80 USDC masuk ke Sari, tenor mulai
                               ↓
         Sari bayar 41 USDC → 500 XLM kembali ke Sari
                               ↓
     Lunas → sisa XLM ke Sari  |  Lewat tenggat → sisa hak Budi
```

**Dikunci Wildan.** Syarat mengikat saat dipasang. Satu penerimaan sah mencairkan pinjaman tanpa tanda tangan kedua pembuat. Dana pihak kedua dan perubahan status diproses dalam satu transaksi. Bila gagal, aset awal tetap tercatat pada permintaan atau tawaran semula dan dapat ditarik setelah pembatalan atau kedaluwarsa. Lihat [marketplace](specs/marketplace/spec.md).

**Dua waktu.** Masa pajang awal 24 jam bisa disesuaikan saat memasang. Sesudahnya aset yang belum terserap bisa ditarik. Tenor utang (contoh 30 hari) baru dihitung dari waktu ledger pencairan. Harga XLM tidak mengubah tenggat.

### 3 · Rancangan layar

**Masuk.** Launch app membuka Overview tanpa memilih peran. Navigasi menyediakan Overview, Borrow, Lend dan My activity. Tanpa koneksi, tampilkan pasar dan kalkulator berlabel. Setelah koneksi, tampilkan posisi yang paling dekat tenggatnya, sisa jaminan dan kredit yang bisa ditarik. Bila kosong, pengguna dapat membuat permintaan atau tawaran. Satu alamat dapat menjadi borrower dan lender di posisi berbeda. Landing page dan gaya visual final ditunda.

**Contoh tampilan sebelum koneksi.** Kalkulator tidak bisa diterima sebagai listing nyata.

```text
Lumend     Overview   Borrow   Lend   My activity        Testnet · Standard
Liquidation-free lending on Stellar                       [ Connect wallet ]

[ Borrow USDC ]   [ Lend USDC ]                        Try an example

Borrow                                     Repayment preview · Example only
Receive                80 USDC             You repay            [ 41.00 ] USDC
Lock                1,000 XLM              Back to your wallet        500 XLM
Total to repay         82 USDC             [  500 to release  |  500 locked  ]
Term                   30 days             Left to repay              41 USDC
[ Browse offers ]                          [ Reset example ]
```

| Permukaan | Apa yang harus jelas dalam sekali lihat |
| --- | --- |
| /borrow dan /lend | Di Borrow, tampilkan nominal, biaya absolut dan tenor setiap penawaran. Di Lend, perlihatkan kebutuhan yang masih terbuka. Jangan menyamakan nominal 2 USDC per tenor dengan APR. |
| Halaman detail permintaan atau tawaran | Status dana, alamat pihak terkait, masa berlaku, jumlah dan konsekuensi. Sebelum menerima, tampilkan “A price drop won’t liquidate your XLM. After the deadline, the lender can claim any XLM still locked.” |
| /activity dan /loans/{id}?deployment=… | Paling atas satu tindakan berikut, lalu saldo utang dan jaminan, waktu lokal beserta zona dan riwayat bukti yang tersedia. Pada lender pisahkan **Available**, **Withdrawn**, **Remaining collateral**. |
| Konfirmasi dan tanda terima | Tampilkan sebelum → sesudah menurut aset, penerima, biaya jaringan dan tenggat. Setelah konfirmasi, tampilkan saldo terverifikasi, ID dan tautan hash. Status pembayaran Sari dan status penarikan Budi terpisah. |

**Khas Lumend.** Satu garis jaminan dengan bagian bebas, akan dilepas, dan masih terkunci. Semua bagian punya teks dan angka. Arsiran berarti pratinjau, warna solid hanya setelah konfirmasi. Sejajarkan nominal untuk memudahkan perbandingan. Ponsel menyusun input → hasil XLM → sisa → aksi, tanpa ketergantungan pada hover. Input angka menjadi kontrol utama, slider opsional. Sediakan fokus keyboard, status yang dibacakan dan tampilan tanpa animasi.

**Risiko bagi Budi.** Sebelum mengikat 80 USDC, tampilkan tiga hasil sebelum biaya. Lunas menghasilkan 82 USDC. Tanpa pembayaran, 1.000 XLM senilai 60 berarti rugi 20. Bila 41 telah dibayar dan 500 XLM tersisa bernilai 30, nilai total 71 berarti rugi 9. Labeli nilai hipotetis. Ini bukan estimasi tingkat gagal bayar. Sari bisa memilih tidak menebus ketika harga jatuh, sehingga kesediaan kedua pihak pada syarat yang sama harus diuji.

### 4 · Arsitektur dan sumber data

| Komponen | Tanggung jawab | Batas kewenangan |
|---|---|---|
| Browser · Next.js, TypeScript, Stellar JS SDK, Varial | Baca posisi, periksa jaringan, simulasi, tampilkan perubahan, minta tanda tangan dan cek hasil | Kunci tetap di wallet. Jam perangkat hanya untuk hitung mundur. |
| Next.js Route Handlers | Baca pasar, aktivitas, posisi dan kesehatan sinkronisasi | Role SQL hanya baca. Tidak menandatangani atau meneruskan perintah pemindahan dana. |
| Worker TypeScript | Satu penulis per deployment, salin event ke PostgreSQL, pantau ketertinggalan dan cocokkan posisi | Tidak berwenang mengklaim dana atau memutus jatuh tempo. |
| Soroban · Rust | Modul pasar, penyelesaian, penyimpanan dan event dalam satu program | Otorisasi, waktu ledger, perhitungan, hak dan perpindahan aset ditentukan kontrak. |

Alur baca adalah **Soroban → RPC → worker → PostgreSQL → API → dashboard**. Alur transaksi adalah **browser → simulasi RPC → persetujuan wallet → RPC → Soroban**. Bagikan binding yang dibuat dari ABI, pemetaan error, unit dan manifest deployment antara web dan worker. Konfirmasi transaksi dari jaringan tetap dapat ditampilkan saat indexer tertinggal.

#### 4.1 · Profil dan identitas

Pasang satu artefak Wasm pada dua alamat Stellar Testnet. Konstruktor menetapkan profil dan pasangan aset sekali saja. Cocokkan network ID, profil dan alamat aset dengan konfigurasi yang diizinkan. Tidak ada metode pengubah waktu, penggantian profil, upgrade atau pengambilan dana admin.

| Profil | Tenor yang dipilih | secondsPerUnit | Durasi uji untuk term 7 |
|---|---|---:|---:|
| Standard | 7, 14, 30 hari | 86.400 | 604.800 detik |
| Accelerated | 7, 14, 30 menit | 60 | 420 detik |

Hanya durasi pinjaman yang berubah. Kedua profil menggunakan jam ledger sebenarnya, bunga per akad yang tetap, masa pajang awal 24 jam, batas transaksi dan TTL data yang independen. Tolak Accelerated di luar Testnet. Sebelum posting tampilkan profil, durasi dan konsekuensi pencairan saat offline. Contoh label **Testnet demo · 7 minutes from funding**. Jangan mengubah bunga demo menjadi imbal hasil tahunan.

Manifest per deployment memuat pengenal `deployment` yang unik dan tidak dipakai ulang, jaringan, contract ID, hash transaksi dan ledger deployment, hash Wasm, profil, secondsPerUnit, versi event, ID kedua kontrak aset dan issuer USDC. Nama profil saja tidak cukup setelah redeploy. Verifikasi nilai dari jaringan dan hasil baca konfigurasi. Cocokkan XLM native dan [USDC Circle Testnet](https://developers.circle.com/stablecoins/usdc-contract-addresses) melalui identitas aset, bukan hanya simbol. Tolak konfigurasi yang tidak cocok. Gunakan pasangan `(deployment, positionId)` pada tabel, URL, cache, tanda terima dan pending action. Pembuat listing baru belum mengetahui ID, sehingga pelacakan dimulai dengan hash transaksi.

#### 4.2 · Antarmuka dan penyimpanan Soroban

| Fungsi | Masukan pokok | Otorisasi dan hasil |
|---|---|---|
| get_config, last_id, get_position | ID untuk satu posisi | Baca konfigurasi dan versi, batas ID, atau data posisi beserta revisi. Tidak mengubah saldo. |
| post_request, fund_offer | maker, P, F, C, term, listingSeconds | Pembuat mengunci C XLM atau P USDC dan mendapat ID baru. Hitung expiresAt = postedAt + listingSeconds dengan penjumlahan yang diperiksa. Masa pajang positif mulai di ledger posting yang berhasil. |
| cancel, refund | positionId | Pembuat membatalkan listing terbuka atau mengambil deposit setelah batal atau kedaluwarsa, tepat sekali. |
| accept | positionId, taker | Pihak lain menerima syarat tetap. Cek ulang waktu, status dan penerima. Deposit pihak kedua serta pencairan P kepada borrower berhasil bersamaan. |
| preview_repay, repay | positionId, payment, expectedPaid untuk eksekusi | Pratinjau membaca posisi terkini. Borrower membayar, menerima XLM dan menambah hak tarik lender. Tolak jika paid berubah. |
| withdraw_usdc, claim_remaining | positionId | Lender menarik seluruh kredit tersedia atau mengklaim sisa XLM sejak tenggat. Kedua hak berdiri sendiri. |

**Catatan posisi.** Instance menyimpan konfigurasi dan ID terakhir. Posisi persisten memakai satu urutan ID tanpa celah untuk kedua sisi. last_id mulai dari 0. Posting pertama mendapat 1 dan kegagalan tidak menggunakan ID. Simpan `revision, kind, maker, P, F, C, term, listingSeconds, postedAt, expiresAt`, status pembatalan dan refund, lalu `borrower, lender, acceptedAt, dueAt, paid, released, withdrawn, claimedXlm`. Identitas dan waktu yang belum ada tetap kosong. Nilai kumulatif bermula di nol. Gunakan [waktu ledger](https://docs.rs/soroban-sdk/latest/soroban_sdk/ledger/struct.Ledger.html#method.timestamp) dalam detik UTC. Hitung `dueAt = acceptedAt + term × secondsPerUnit` saat pencairan berhasil. Periksa overflow waktu dan ID.

| Kondisi | Aksi yang tersedia |
|---|---|
| Belum diterima, belum dibatalkan, now < expiresAt | Pihak lain dapat menerima atau pembuat dapat membatalkan. Hanya satu transisi menang. |
| Dibatalkan atau now ≥ expiresAt tanpa pencairan | Hanya refund deposit yang belum diambil. |
| Sudah cair, paid < D, now < dueAt | Borrower dapat membayar. Harga tidak memengaruhi tenggat. |
| Sudah cair, paid < D, now ≥ dueAt | Lender dapat mengklaim sisa XLM yang belum diambil. Tidak ada transfer otomatis. |
| paid = D | Lunas. Tidak ada XLM untuk diklaim. |
| paid > withdrawn pada tahap mana pun setelah cair | Lender dapat menarik selisih, termasuk setelah lunas atau klaim. |

Jangan jadikan satu label status sebagai satu-satunya sumber hak. Setelah tenggat, sisa nominal yang tidak ditebus adalah informasi historis dan tidak bisa dibayar lagi. Posisi yang sudah cair selesai untuk kedua pihak bila seluruh XLM sudah dilepas atau diklaim dan saldo USDC tersedia nol.

**Penyimpanan.** Saat ada mutasi, perpanjang masa aktif posisi, instance dan kode menuju batas listing atau tenggat relevan ditambah 14 hari cadangan, sesuai batas jaringan. TTL dihitung dalam ledger. Gunakan parameter jaringan, jangan menskalakan TTL dengan profil demo. Pantau data mendekati arsip. Untuk data terarsip, [simulasikan pemulihan](https://developers.stellar.org/docs/build/guides/archival/restore-data), tampilkan biaya kepada penanda tangan, pulihkan terpisah bila diperlukan lalu simulasi ulang. Hak dan tenggat asli tetap berlaku.

**Error.** Pisahkan Unauthorized, Unavailable, Expired, TooEarly, StalePreview, InvalidAmount dan NothingDue dari kegagalan transfer, penyimpanan, provider atau wallet. Pemetaan angka ABI harus stabil dan diuji bersama klien. Salah signer memerlukan pemilihan ulang akun. Konflik memerlukan data dan simulasi baru. Kegagalan penerima memerlukan perbaikan trustline atau kapasitas sebelum mengulang. Jika penerima offline, pencairan yang gagal meninggalkan listing semula beserta depositnya.

#### 4.3 · Hitungan dan perpindahan aset

**Aritmetika kontrak.** P adalah pokok dan F adalah bunga tetap dalam unit dasar USDC. C adalah jaminan dalam unit dasar XLM. Kedua aset memakai [tujuh desimal](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/assets). Validasi P > 0, F ≥ 0, C > 0 dan D = P + F dengan operasi yang memeriksa overflow. Batasi C dan D hingga maksimum i64 untuk akun klasik. Dengan paidAfter ≤ D, produk C × paidAfter muat dalam i128. Pertahankan integer sampai penyajian. Nominal F mengikat meski tampilan persentase dibulatkan.

```text
paidAfter      = paidBefore + payment
releasedTarget = floor(C × paidAfter / D)
releaseNow     = releasedTarget − releasedBefore
availableUSDC  = paidAfter − withdrawn
lockedXLM      = C − releasedTarget − claimedXlm
```

Per pembayaran, tolak input nol atau negatif, kelebihan bayar dan hasil nol. Hitung sisa saat pelunasan terakhir secara tepat. Sebelum pencairan, pisahkan jaminan XLM untuk permintaan atau pokok USDC untuk tawaran per ID. Setelah pencairan, hanya pembayaran yang belum ditarik yang menjadi hak USDC lender. Tidak ada subsidi lintas ID. Perubahan saldo dan catatan terkait harus [atomik](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions). Badan kontrak menggunakan [require_auth](https://developers.stellar.org/docs/build/guides/auth/contract-authorization), serta alamat token yang dipatok sekali untuk jaringan. Pembayaran USDC masuk ke kontrak agar [trustline](https://developers.stellar.org/docs/tokens/stellar-asset-contract) lender yang bermasalah tidak memblokir pelunasan.

#### 4.4 · Event dan PostgreSQL

Setiap perubahan posisi yang berhasil menerbitkan tepat satu event bisnis Lumend. Topik mengidentifikasi versi, aksi dan positionId. Payload menyertakan revision mulai dari 1, actor, timestamp ledger dan kondisi posisi setelah aksi sesuai bagian 4.2. Aksi mengikuti fungsi mutasi di atas. Delta bisa dihitung dari dua revisi berurutan. Simulasi, transaksi gagal dan berlalunya waktu tidak memicu event bisnis. Filter `type=contract` dan alamat Lumend. Jangan ikut menghitung transfer token sebagai cicilan kedua. [RPC 30](https://github.com/stellar/stellar-rpc/blob/v30.0.1/CHANGELOG.md) sudah menghapus field `inSuccessfulContractCall`.

| Tabel | Kunci dan isi minimum | Kegunaan |
|---|---|---|
| events | Unik (deployment, eventId) dan (deployment, positionId, revision). Simpan ledger, urutan transaksi dan event, closeTime, txHash, topik, XDR, versi, aksi, aktor dan hasil dekode. | Riwayat per posisi dan bukti transaksi. Satu hash dapat memiliki banyak event. |
| positions | PK (deployment, positionId). Data bagian 4.2, revisi dan ledger perubahan terakhir. Indeks pada deployment, sisi, status tersimpan, ID serta alamat maker, borrower dan lender. | Pasar dan posisi per wallet. Hitung kelayakan berbasis waktu saat membaca. |
| sync_state | PK deployment. Identitas dari manifest, cursor yang valid bila ada, ledger terakhir yang lengkap dan waktu penutupannya, kepala jaringan yang diamati, waktu cek, status, rentang riwayat yang hilang. | Melanjutkan proses, melacak ketertinggalan dan memisahkan riwayat setelah reset. |

Gunakan BIGINT untuk jumlah aset yang dibatasi i64 dan NUMERIC(20,0) untuk ID u64. Hindari Number JavaScript untuk ID dan nominal. Gunakan BigInt saat menghitung. Terapkan batas nonnegatif, withdrawn ≤ paid ≤ D dan released + claimedXlm ≤ C. Kredit belum ditarik dan jaminan terkunci dihitung dari angka kumulatif, bukan dijumlahkan ulang dari event yang diputar kembali.

1. Periksa identitas deployment dan [rentang RPC](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getHealth). Mulai dari ledger deployment atau ledger lengkap terakhir ditambah satu. Gunakan [getEvents](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents) dengan rentang kecil yang dibatasi kepala jaringan teramati. Awal inklusif, akhir eksklusif. Halaman lanjutan memakai cursor apa adanya tanpa kedua batas.
2. Selesaikan rentang sebelum menerbitkan hasilnya. Untuk [RPC 30.0.1](https://github.com/stellar/stellar-rpc/blob/6b6ec60c8bde5a93984b6290065d3882d384b25d/cmd/stellar-rpc/internal/methods/get_events.go#L251-L269), batasi rentang awal misalnya 256 ledger, jauh di bawah batas pemindaian 10.000. Jika cursor sama dengan ID event terakhir, lanjutkan karena halaman bisa terpotong oleh ukuran atau jumlah. Jika melihat event melampaui rentang, baca kembali bagian di luar batas pada batch berikutnya. Uji penanda akhir rentang provider termasuk rentang kosong. Jangan menebak cakupan dari jumlah hasil atau latestLedger. Hentikan kemajuan saat cakupan tidak pasti.
3. Terapkan hasil berurutan dengan satu penulis per deployment dan [satu transaksi PostgreSQL](https://www.postgresql.org/docs/current/tutorial-transactions.html) per rentang kecil. Catat bukti unik, terapkan revisi berikutnya sekali, perbarui checkpoint dan waktu penutupan ledger yang telah diproses, termasuk saat tidak ada event. Gunakan latestLedgerCloseTime hanya jika latestLedger sama dengan batas terakhir yang lengkap. Jika berbeda, ambil ledgerCloseTime dari [getLedgers](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getLedgers) untuk nomor ledger tersebut. Jika waktu tidak tersedia, jangan majukan checkpoint. Jika terhenti sebelum commit, baca ulang rentangnya. Dekoder yang tidak mengenali versi, lompatan revisi atau payload yang bertentangan menghentikan stream terkait sebelum data rusak.
4. Jika worker tertinggal di luar retensi, tandai celah, catat titik awal rekonsiliasi, baca ID terakhir dan [catatan per ID](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getLedgerEntries) dalam kelompok. Kejar perubahan sejak titik awal itu, termasuk posisi baru. Gunakan revision dan lastModifiedLedgerSeq agar bukti lama dapat diisi tanpa menimpa nilai baru. Tandai posisi yang belum pulih. Aktifkan status terkini setelah pemeriksaan konsistensi. Biarkan riwayat parsial sampai bukti benar tersedia.
5. Saat [reset Testnet](https://developers.stellar.org/docs/networks), hentikan sinkronisasi identitas lama, pisahkan bukti historis dan verifikasi manifest baru. Backup tidak memulihkan hak on-chain yang dihapus reset.

#### 4.5 · API baca dan pemulihan pengguna

Semua endpoint menerima parameter `deployment` dari daftar manifest yang diizinkan. Sertakan `network, deployment, contractId, profile, source, indexedThrough, indexedCloseTime, checkedAt, freshness, historyCoverage`. Gunakan null untuk checkpoint yang belum ada. Nilai waktu berupa detik Unix. Nilai aset dan ID posisi berupa string bilangan bulat desimal. Waktu lokal selalu menyertakan zona. Jangan menampilkan data dua profil dalam satu saldo.

| GET | Input dan hasil |
|---|---|
| /api/market | kind requests atau offers, filter term opsional. Ambil listing terbuka dengan ID menurun. |
| /api/positions/{id} | Detail posisi, revisi, pihak, syarat, saldo, waktu dan hak per pihak. Tautan UI menyertakan deployment yang sama. |
| /api/activity | address dan view positions atau events. Sertakan kedua peran. Urutkan posisi menurut ID dan event menurut urutan ledger, transaksi dan event, terbaru dahulu. |
| /api/health | Ledger lengkap terakhir, kepala teramati, selisih, status worker dan usia data. Jangan bocorkan kredensial atau koneksi internal. |

Daftar memakai limit awal 20, rentang 1–100 dan nextCursor yang terikat pada deployment, endpoint dan filter. Lanjutkan dari item terakhir yang diperiksa walau halaman terfilter kosong. Tolak input salah dengan 400. Gunakan 404 bila ID diketahui tidak ada. Data yang belum bisa dibaca tanpa snapshot menghasilkan 503. Snapshot lama tetap bisa dibaca dengan label usia. Status terkini membutuhkan cakupan sampai kepala terakhir yang diamati dan pengecekan RPC berhasil yang masih baru. Tandai tertinggal saat cek gagal, worker tertinggal atau tidak ada pemeriksaan selama 30 detik. Riwayat parsial terpisah dari status ini.

**Sebelum tanda tangan.** Periksa akun, deployment, aset, reserve, saldo dan kapasitas penerima. [Simulasikan](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/simulateTransaction) aksi terbaru di jaringan. Saat indexer tertinggal, detail posisi bisa dibaca langsung dari kontrak untuk pembayaran. Tampilkan sumber dan ledger data itu. Cocokkan fungsi, argumen, otorisasi, penerima, fee dan batas validitas transaksi dengan review. Batasi penerimaan dan pembayaran hingga sebelum batas terkait. Jika akun atau profil berubah, abaikan review lama. [Varial](https://docs.varialwallet.com/) menjadi target wallet desktop.

**Setelah tanda tangan.** Simpan hash dan konteks aksi sebelum mengirim. Jangan simpan seed. [PENDING atau DUPLICATE](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/sendTransaction) memerlukan pemeriksaan [getTransaction](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction). NOT_FOUND atau respons hilang belum membuktikan kegagalan. Setelah refresh, lanjutkan pemeriksaan berdasarkan hash. Sampai status akhir atau rekonsiliasi setelah kedaluwarsa, cegah pengiriman kedua. Tampilkan hasil jaringan yang terkonfirmasi lebih dahulu dan tunggu revisi terkait sebelum menggantinya dengan data indexer. Jika semua RPC gagal, tampilkan waktu data terakhir dan peringatan bahwa tenggat terus berjalan.

#### 4.6 · Operasi layanan

Vercel melayani Next.js dan API baca lewat HTTPS. PostgreSQL berada di Supabase Singapore. Worker memakai Node 24 dan systemd user non-root di VPS. Pisahkan role baca, penulis dan migrasi. Verifikasi TLS ke pooler, gunakan koneksi sesi untuk advisory lock worker. Gunakan akses minimal, health check, backup di luar host dan latihan restore terisolasi. Pantau ketertinggalan worker, error dekode, celah riwayat, koneksi RPC dan TTL. SDF menjadi kandidat RPC utama dan Gateway FM cadangan. Periksa jaringan, identitas kontrak dan retensi sebelum melanjutkan dari batas lengkap terakhir pada provider lain. Jangan mengirim ulang transaksi pengguna saat pergantian provider.

Periksa kompatibilitas sebelum mengunci versi. Acuan riset 21 Desember 2026 adalah Node 24, [Stellar CLI 30.0.1 dan Rust SDK 30.0.0](https://developers.stellar.org/docs/networks/software-versions), JS SDK 17.5.0 dan Varial SDK 7.0.0. Catat versi yang benar-benar diuji. Gunakan akun Stellar klasik dengan reserve dan trustline realistis. [Lingkungan tes Rust](https://developers.stellar.org/docs/build/guides/testing/test-environment) perlu disesuaikan agar kasus ini teruji.

### 5 · Bukti dua posisi

Gunakan dua akun dengan trustline USDC aktif. Tabel menunjukkan alokasi per posisi, di luar biaya jaringan dan reserve. Jika keduanya aktif bersamaan, siapkan 200 XLM bebas untuk Sari, 16 USDC untuk Budi dan cadangan bunga 0,40 USDC untuk Sari agar keduanya dapat dilunasi saat latihan. Tambahkan XLM untuk biaya dan reserve masing-masing.

| Tahap | XLM di kontrak | USDC di kontrak | Hasil yang dapat diperiksa |
|---|---:|---:|---|
| A · Standard, tawaran 30 hari | 0 | 8 | Budi menyetor 8 USDC. |
| A · Sari menerima | 100 | 0 | Sari menerima 8 USDC. Total tebus 8,20. |
| A · Bayar 4,10 | 50 | 4,10 | Sari memegang kembali 50 XLM. |
| A · Bayar 4,10 lagi | 0 | 8,20 | Sari menerima 50 XLM terakhir sebelum tenggat. |
| A · Budi menarik USDC | 0 | 0 | Budi menerima 8,20 USDC. |
| B · Accelerated, permintaan 7 menit | 100 | 0 | Sari menyetor 100 XLM dan memutus koneksi. |
| B · Budi mendanai | 100 | 0 | Sari menerima 8 USDC tanpa tanda tangan kedua. Tenggat 420 detik sejak pencairan. |
| B · Bayar 4,10 | 50 | 4,10 | Sari kembali dan menerima 50 XLM. |
| B · Tenggat tercapai | 50 | 4,10 | Klaim tersedia tanpa transfer otomatis. |
| B · Budi mengklaim | 0 | 4,10 | Budi menerima sisa 50 XLM. Hak tarik USDC tetap ada. |
| B · Budi menarik USDC | 0 | 0 | Budi menerima 4,10 USDC. Kedua hak sudah dipenuhi. |

B boleh dimulai lebih dahulu agar waktunya bertepatan dengan demo. Catat profil, kedua contract ID, kesamaan hash Wasm, ID posisi, otorisasi pendanaan, waktu ledger, saldo dan hash transaksi tiap langkah. Bedakan rekaman, simulasi, hasil lokal dan transaksi langsung. Tunjukkan durasi nyata bila waktu tunggu dipotong. Uji batas detik dengan jam lokal terkontrol secara terpisah. Bukti tujuh menit tidak menguji ketahanan posisi selama 30 hari.

## Risks / Trade-offs

- Tanpa oracle, kondisi harga basi bisa merugikan lender. Ia bisa menilai permintaan sebelum mendanai, atau membatalkan tawarannya sendiri sebelum diambil. Tawaran singkat membatasi durasi risiko, tanpa menjamin keamanan pokok.
- Menyetor lebih dahulu menjadikan tawaran siap diambil, tetapi dana menunggu. Tunjukkan kapan dan bagaimana mengembalikannya. Pembatalan dan penarikan terpisah memberi jalan keluar bila trustline bermasalah.
- Sari dapat mulai berutang ketika offline. Saat memasang permintaan, jelaskan hal itu beserta durasi pinjaman, jumlah tebus dan batas waktu pendanaan.
- Ketika VPS mati, API tetap bisa membaca snapshot terakhir dari Supabase dengan label usang. Kegagalan database memutus pembacaan terindeks. Uji pemulihan dan simpan bukti transaksi di luar host. Daftar dari database dapat tertinggal meski kontrak sudah berubah.
- Tenggat tetap berjalan saat wallet atau RPC gagal. Tunjukkan sisa waktu dan beri peringatan saat mendekati batas. Tidak ada janji transaksi yang baru ditandatangani pasti sempat masuk.
- Validasikan ketersediaan [USDC testnet Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses), saldo untuk biaya dan cadangan, serta SDK wallet lebih awal. Gunakan dua akun siap uji, tanpa kunci di source. [Faucet Circle](https://faucet.circle.com/) memiliki pembatasan. Gunakan skenario kecil 8 + 0,20 USDC dengan 100 XLM untuk uji ulang.

## Rubrik dan bukti

[Rincian Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) diperiksa melalui [Scout](https://stellarlight.xyz/api/hackathons/stellar-hacks-full-orbit) pada 21 Desember 2026. Angka adalah bobot resmi, tidak memprediksi skor Lumend.

| Kriteria | Bukti yang dituju |
| --- | --- |
| Working product · 30, pemecah seri | Jalankan dari checkout bersih. Dua akun, satu pinjaman, bukti hash sebelum dan sesudah. Ulangi kasus telat dengan posisi terpisah. |
| Innovation · 25 | Perlihatkan XLM kembali sebelum lunas dan absennya pemicu likuidasi harga. Akui inspirasi [MYSO](https://github.com/mysofinance/v2) dan bandingkan mekanisme dengan [Lumbung](https://github.com/MOONAJI/Lumbung/blob/59f6400f911b17d74e2e969563e605fddae111a7/contracts/notes/src/lib.rs#L442-L483). |
| Market fit · 25 | Tunjukkan satu penawaran identik ke pemegang XLM dan USDC. Uji apa yang mereka pahami, syarat yang ditolak dan alasannya. Catat jika belum ada wawancara. |
| Code quality · 20 | ABI dan unit konsisten, uji otorisasi dan konservasi aset, log kegagalan yang berguna, CI, README yang menunjukkan keterbatasan dan bukti build. |

### Pertanyaan yang masih perlu divalidasi

Apakah pembuat bersedia menyetor XLM atau USDC saat memasang syarat? Berapa lama kedua pihak bersedia menunggu? Apakah harga dan imbalan contoh benar-benar diterima keduanya? Ini pertanyaan riset pengguna. Aplikasi yang berhasil dijalankan belum menjawabnya.
