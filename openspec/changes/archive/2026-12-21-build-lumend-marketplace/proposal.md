# Lumend · Rancangan produk untuk Stellar Full Orbit

> **Liquidation-free lending on Stellar**\
> Spesifikasi Testnet · 21 Desember 2026 · [Alur dan desain teknis](design.md) · [Urutan implementasi dan bukti](tasks.md)

## Why

Sari perlu USDC sekarang. Ia khawatir XLM dijual saat harga jatuh sesaat. Saat baru mampu membayar 41 dari 82 USDC, ia ingin langsung memegang kembali 500 dari 1.000 XLM. Budi bersedia mempertimbangkan pendanaan jika ia tahu berapa yang berpotensi hilang, kapan uangnya tersedia dan apa yang bisa ia klaim.

**Terkunci oleh Wildan** — nama Lumend, tagline di atas, pasar dua arah dan pengembangan berbasis spesifikasi melalui OpenSpec. Pembuat permintaan mengunci XLM atau pembuat tawaran menyetor USDC. Pihak lain menerima syarat persis itu dan langsung mencairkan pinjaman tanpa konfirmasi kedua dari pembuat. Tenor dimulai saat pencairan.

**Ekonomi dikunci Wildan.** Pembuat di kedua sisi memilih jumlah USDC, jumlah XLM, bunga tetap untuk satu tenor serta jangka pinjaman 7, 14 atau 30 hari. Tidak ada rasio jaminan baku. Masa pajang terpisah dari tenor.

**Arsitektur yang disetujui.** Gunakan indexer dan PostgreSQL sejak awal agar riwayat transaksi tetap bisa dibaca saat RPC terganggu.

**Pilihan teknis untuk versi lomba.** Kontrak menerapkan pelepasan jaminan secara kumulatif dan memisahkan penarikan USDC dari klaim sisa XLM. Profil Accelerated memperpendek tenor hanya untuk bukti Testnet. Nominal dan persentase bunga pada contoh adalah ilustrasi. Spesifikasi ini belum membuktikan implementasi, permintaan pasar atau kesiapan memakai dana sungguhan.

## What Changes

- Jelajahi persyaratan dan coba hitungan sebelum koneksi dompet. Pisahkan contoh dari transaksi nyata.
- Sari dapat memasang permintaan dengan jaminan atau Budi memasang tawaran berdana. Masa pajang awal 24 jam bisa diubah saat memasang. Pembuat bisa batal sebelum terserap dan menarik asetnya setelah batal atau kedaluwarsa.
- Selama tenor, penurunan harga tidak memicu likuidasi. Setiap pembayaran mengembalikan XLM sebanding. Setelah batas waktu, hanya sisa XLM yang bisa diklaim lender jika belum lunas.
- Satu dashboard melayani kedua peran. Wallet menandatangani setelah simulasi. Bila respons terputus, cek hash sebelum mencoba lagi.
- Pisahkan Standard (7/14/30 hari) dan Accelerated (7/14/30 menit) dengan dua alamat Testnet dari Wasm yang sama. Pertahankan masa pajang dan bunga tetap. Gunakan waktu ledger yang sebenarnya.
- Salin event per deployment ke PostgreSQL. Tunjukkan usia data dan celah riwayat. Verifikasi hak dengan kontrak sebelum transaksi.

## Capabilities

### New Capabilities

- [`marketplace`](specs/marketplace/spec.md) — permintaan, tawaran berdana, pembatalan, pengembalian dan pencairan.
- [`loan-settlement`](specs/loan-settlement/spec.md) — pembayaran, penarikan, jatuh tempo dan konservasi dana.
- [`wallet-experience`](specs/wallet-experience/spec.md) — layar, otorisasi, risiko, pembacaan data dan pemulihan transaksi.
- [`indexed-data`](specs/indexed-data/spec.md) — event, penyimpanan PostgreSQL, sinkronisasi, pemulihan, API dan operasi layanan.
- [`judge-verification`](specs/judge-verification/spec.md) — perjalanan yang dapat diulang, pembuktian testnet dan validasi kegunaan.

### Modified Capabilities

Belum ada spesifikasi produksi. Ini perubahan pertama.

## Impact

Satu aplikasi Next.js, satu worker TypeScript, PostgreSQL dan dua instance Soroban di Stellar Testnet. Risiko utama meliputi salah deployment, salah otorisasi, pengembalian berganda, data lama dan hak tarik yang tersembunyi. Landing page dan pemolesan visual ditunda. Integrasi harga, DEX, Blend, agunan lintas aset, KYC, reputasi, chat, AI dalam produk dan mainnet di luar ruang lingkup.

**Ukuran keberhasilan.** Juri dapat mengikuti dua posisi dari pencairan sampai selesai. A lunas dini di Standard. B dibayar sebagian lalu sisa XLM diklaim di Accelerated. Keduanya menunjukkan XLM kembali sebelum lunas dan membedakan hak tarik USDC dari uang yang sudah masuk wallet. [Rubrik kompetisi dan prioritas teknis](design.md#rubrik-dan-bukti).
