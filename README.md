# Jadwal Toko (Supabase + GitHub + Vercel)

Aplikasi plan kirim toko: **Dashboard** (ON/OFF toko, plan vs aktual SL), **Jadwal Toko** (matriks centang),
**Atur Hari Kirim** (lampu hijau per hari), **Geser Jadwal** (SO / libur), **Pengaturan** (pengguna, riwayat).

```
index.html  app.css  app.js  config.js      <- aplikasi (tanpa build, tanpa server sendiri)
supabase/01_schema.sql                      <- struktur database
supabase/02_data_awal.sql                   <- 3.357 toko + 140 group dari file JPF Anda
```

## Langkah pasang (sekitar 20 menit)

### 1. Repo GitHub baru
1. github.com > **New repository** > nama `jadwal-toko` > **Private** > Create.
2. **uploading an existing file** > tarik SEMUA isi folder ini (index.html, app.css, app.js, config.js, vercel.json, folder `supabase`) > Commit.
   (Repo lama tidak dipakai lagi; tidak perlu dihapus.)

### 2. Project Supabase baru
1. supabase.com > **New project** (region Singapore) > simpan database password.
2. **SQL Editor > New query**: tempel isi `supabase/01_schema.sql` > **Run**. Harus muncul "Success".
3. **New query** lagi: tempel isi `supabase/02_data_awal.sql` > **Run**. (File ~340 KB; jika editor menolak, jalankan per bagian: bagian `insert into toko` dan `insert into hari_kirim` masing-masing dipecah per blok.)
4. **Authentication > Providers > Email**: matikan **Confirm email** dan matikan **Allow new users to sign up**.
5. **Authentication > Users > Add user > Create new user**: email `admin3@jwp.app` + password, centang **Auto Confirm User**.
   Pengguna **pertama** otomatis menjadi **admin**. Pengguna berikutnya otomatis **viewer**; ubah perannya di aplikasi (Pengaturan > Pengguna).
6. **Project Settings > API**: salin **Project URL** dan **anon public key**.

### 3. Isi config.js
Di GitHub buka `config.js` > ikon pensil > ganti `SUPABASE_URL` dan `SUPABASE_ANON_KEY` > Commit.
(anon key memang boleh publik: semua tabel terkunci, data hanya bisa diakses lewat fungsi yang mengecek login dan peran.)

### 4. Deploy di Vercel
1. vercel.com > **Add New > Project** > pilih repo `jadwal-toko` > Framework Preset **Other** > Deploy.
2. Buka alamat yang diberikan, login: username `admin` (tanpa @...) + password tadi.
3. Perubahan berikutnya: edit file di GitHub, Vercel otomatis deploy ulang.

### 5. Pemakaian pertama
1. **Dashboard > Upload SL**: pilih file `Per_Toko_....xlsx`. Yang dibaca hanya Tanggal, Kode Toko, Qty (PB/Pick/Ship) dan Rp (PB/Pick/Ship). Tanggal yang sama diupload ulang = diganti.
2. Kode di SL yang belum ada di master muncul di **Perlu dicek** dengan tombol **Tambah**.

## Cara kerja singkat
- **Hari kirim**: 1=Senin ... 7=Minggu, disimpan berversi (berlaku mulai tanggal X; jadwal lama tidak berubah). Awal diisi dari `JADWAL KIRIMAN` group di file JPF (cocok dengan hari kirim SL Desember untuk 3.292 dari 3.333 toko).
- **ON/OFF**: OFF = tidak ada di Jadwal Toko, plan, dan hitungan aktual. Jika toko OFF masih ada SL, muncul di **Perlu dicek**.
- **Geser**: semua plan mulai tanggal X (sampai akhir bulan, pada branch/toko yang dipilih) mundur N hari; tanggal X kosong; yang melewati akhir bulan dibuang. Bisa lebih dari satu geser (berurutan); hapus geser = jadwal kembali.
- **Aktual**: toko dihitung terkirim pada tanggal itu bila Qty Ship > 0 atau Rp Ship > 0.
- **Peran**: admin (semua), editor (ubah jadwal, ON/OFF, upload), viewer (lihat saja).

## Catatan data
- Kode **BJ74** ada dua kali di file JPF (toko berbeda); hanya yang pertama diimpor. Periksa yang kedua.
- 2 toko diset OFF dari awal (`1J1D`, `1JD1`): sudah ada tanggal tutup dan tidak ada SL 1-8 Des.
- 8 kode di SL belum ada di master: `2J6M BJ53 BJ62 JE66 JE77 VD04 VD08 VD09`.
