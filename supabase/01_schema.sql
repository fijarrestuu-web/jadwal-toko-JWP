-- =====================================================================
--  JADWAL TOKO  -  struktur database Supabase
--  Jalankan SEKALI di: Supabase > SQL Editor > New query > Run
--  (aman diulang: memakai "if not exists" / "create or replace")
-- =====================================================================

-- ---------- 1. TABEL ----------------------------------------------------
-- Pengguna aplikasi (login dibuat di Authentication; peran diatur di sini)
create table if not exists profil (
  id        uuid primary key references auth.users(id) on delete cascade,
  username  text,
  role      text not null default 'viewer' check (role in ('admin','editor','viewer')),
  aktif     boolean not null default true,
  dibuat    timestamptz not null default now()
);

create table if not exists branch (
  nama  text primary key,
  urut  int  not null default 99
);

-- Group = pola hari kirim standar (mis. BDG01 = Senin & Jumat). Hari: 1=Senin ... 7=Minggu
create table if not exists grup (
  nama    text primary key,
  branch  text references branch(nama) on update cascade,
  hari    smallint[] not null default '{}'
);

create table if not exists toko (
  kode        text primary key,
  ins         text,                         -- inisial 4 huruf
  nama        text not null,
  branch      text not null references branch(nama) on update cascade,
  grup        text,
  aktif       boolean not null default true, -- ON/OFF. OFF = tidak masuk jadwal & data
  ket         text,
  diubah      timestamptz not null default now()
);
create index if not exists toko_branch_idx on toko(branch);

-- Hari kirim per toko, berversi: berlaku mulai tanggal tertentu (jadwal lama tidak berubah)
create table if not exists hari_kirim (
  id            bigserial primary key,
  kode          text not null references toko(kode) on delete cascade on update cascade,
  berlaku_mulai date not null default date '2000-01-01',
  hari          smallint[] not null,
  unique (kode, berlaku_mulai)
);

-- Geser jadwal (SO / libur): semua plan mulai tanggal X sampai akhir bulan mundur N hari
create table if not exists geser (
  id         bigserial primary key,
  mulai      date not null,
  hari       int  not null check (hari between 1 and 14),
  branch     text,           -- null = semua branch
  kode_list  text[],         -- null = semua toko di branch tsb
  ket        text,
  oleh       text,
  dibuat     timestamptz not null default now()
);
create index if not exists geser_mulai_idx on geser(mulai);

-- Aktual dari laporan "Per Toko" (SL): satu baris per toko per tanggal
create table if not exists sl (
  tanggal   date   not null,
  kode      text   not null,
  qty_pb    int    not null default 0,
  qty_pick  int    not null default 0,
  qty_ship  int    not null default 0,
  rp_pb     bigint not null default 0,
  rp_pick   bigint not null default 0,
  rp_ship   bigint not null default 0,
  primary key (tanggal, kode)
);
create index if not exists sl_kode_idx on sl(kode);

create table if not exists sl_upload (
  id        bigserial primary key,
  waktu     timestamptz not null default now(),
  oleh      text,
  nama_file text,
  jml_baris int,
  tgl_min   date,
  tgl_max   date
);

create table if not exists riwayat (
  id      bigserial primary key,
  waktu   timestamptz not null default now(),
  oleh    text,
  aksi    text not null,
  kode    text,
  detail  jsonb
);
create index if not exists riwayat_waktu_idx on riwayat(waktu desc);

-- ---------- 2. KEAMANAN --------------------------------------------------
-- Semua tabel terkunci. Aplikasi hanya boleh memakai fungsi (RPC) di bawah.
alter table profil      enable row level security;
alter table branch      enable row level security;
alter table grup        enable row level security;
alter table toko        enable row level security;
alter table hari_kirim  enable row level security;
alter table geser       enable row level security;
alter table sl          enable row level security;
alter table sl_upload   enable row level security;
alter table riwayat     enable row level security;
revoke all on profil, branch, grup, toko, hari_kirim, geser, sl, sl_upload, riwayat from anon, authenticated;

-- Pengguna baru otomatis dapat profil. Pengguna PERTAMA menjadi admin.
create or replace function fn_user_baru() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profil(id, username, role)
  values (new.id, split_part(new.email,'@',1),
          case when exists(select 1 from profil) then 'viewer' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists trg_user_baru on auth.users;
create trigger trg_user_baru after insert on auth.users
  for each row execute function fn_user_baru();

-- ---------- 3. FUNGSI BANTU ---------------------------------------------
create or replace function fn_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profil where id = auth.uid() and aktif
$$;

create or replace function fn_perlu(minimal text) returns void
language plpgsql stable security definer set search_path = public as $$
declare r text := fn_role(); n int; m int;
begin
  n := case r when 'admin' then 3 when 'editor' then 2 when 'viewer' then 1 else 0 end;
  m := case minimal when 'admin' then 3 when 'editor' then 2 else 1 end;
  if n < m then raise exception 'Anda tidak punya izin untuk aksi ini'; end if;
end $$;

create or replace function fn_log(p_aksi text, p_kode text, p_detail jsonb) returns void
language sql security definer set search_path = public as $$
  insert into riwayat(oleh, aksi, kode, detail)
  values ((select username from profil where id = auth.uid()), p_aksi, p_kode, p_detail)
$$;

create or replace function fn_hari_ini() returns date
language sql stable as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

-- ---------- 4. MESIN PLAN -------------------------------------------------
-- Plan sebulan = hari kirim toko AKTIF (versi yang berlaku di tanggal itu)
--   lalu dikenai geser: setiap plan yang jatuh pada/setelah tanggal mulai geser
--   mundur N hari (berurutan sesuai urutan geser dibuat). Yang lewat akhir bulan dibuang.
-- p_extra = geser rekaan (untuk pratinjau, belum disimpan).
create or replace function fn_plan(p_periode text, p_extra jsonb default null)
returns table(kode text, tgl date)
language plpgsql stable security definer set search_path = public as $$
declare
  v_start date := (p_periode || '-01')::date;
  v_end   date := ((p_periode || '-01')::date + interval '1 month - 1 day')::date;
begin
  return query
  with recursive sh as (
    select row_number() over (order by x.ord, x.id) as rn, x.mulai, x.hari, x.branch, x.kode_list
    from (
      select g.id, 0 as ord, g.mulai, g.hari, g.branch, g.kode_list
        from geser g where g.mulai between v_start and v_end
      union all
      select 0::bigint, 1, (p_extra->>'mulai')::date, (p_extra->>'hari')::int,
             nullif(p_extra->>'branch',''),
             case when jsonb_typeof(p_extra->'kode_list') = 'array' and jsonb_array_length(p_extra->'kode_list') > 0
                  then array(select jsonb_array_elements_text(p_extra->'kode_list')) end
       where p_extra is not null
    ) x
  ),
  base as (
    select t.kode, t.branch, d::date as tgl
      from toko t
      cross join generate_series(v_start, v_end, interval '1 day') d
     where t.aktif
       and extract(isodow from d)::int = any (
             (select h.hari from hari_kirim h
               where h.kode = t.kode and h.berlaku_mulai <= d::date
               order by h.berlaku_mulai desc limit 1)::int[])
  ),
  r as (
    select b.kode, b.branch, b.tgl, 0 as rn from base b
    union all
    select r.kode, r.branch,
           case when (s.branch is null or s.branch = r.branch)
                 and (s.kode_list is null or r.kode = any (s.kode_list))
                 and r.tgl >= s.mulai
                then r.tgl + s.hari else r.tgl end,
           s.rn::int
      from r join sh s on s.rn = r.rn + 1
  )
  select r.kode, r.tgl from r
   where r.rn = (select count(*) from sh) and r.tgl <= v_end;
end $$;

-- ---------- 5. FUNGSI UNTUK APLIKASI (RPC) -----------------------------------
create or replace function app_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('username', username, 'role', role)
    from profil where id = auth.uid() and aktif
$$;

-- Semua data untuk satu bulan (satu panggilan)
create or replace function app_state(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  per text := coalesce(p->>'periode', to_char(fn_hari_ini(), 'YYYY-MM'));
  v_start date := (per || '-01')::date;
  v_end date := ((per || '-01')::date + interval '1 month - 1 day')::date;
  hi date := fn_hari_ini();
  res jsonb;
begin
  perform fn_perlu('viewer');
  select jsonb_build_object(
    'periode', per,
    'nd', extract(day from v_end)::int,
    'hari_ini', hi,
    'role', fn_role(),
    'branch', (select coalesce(jsonb_agg(nama order by urut, nama), '[]') from branch),
    'grup', (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'branch', branch, 'hari', hari) order by nama), '[]') from grup),
    'toko', (select coalesce(jsonb_agg(jsonb_build_object(
               'k', t.kode, 'i', t.ins, 'n', t.nama, 'b', t.branch, 'g', t.grup, 'a', t.aktif, 'ket', t.ket,
               'h', (select h.hari from hari_kirim h where h.kode = t.kode and h.berlaku_mulai <= hi order by h.berlaku_mulai desc limit 1),
               'hn', (select jsonb_build_object('mulai', h.berlaku_mulai, 'hari', h.hari) from hari_kirim h where h.kode = t.kode and h.berlaku_mulai > hi order by h.berlaku_mulai limit 1)
             ) order by t.branch, t.kode), '[]') from toko t),
    'plan', (select coalesce(jsonb_object_agg(q.kode, q.hr), '{}') from (
               select kode, jsonb_agg(extract(day from tgl)::int order by tgl) hr from fn_plan(per) group by kode) q),
    'sl', (select coalesce(jsonb_object_agg(q.kode, q.hr), '{}') from (
               select kode, jsonb_agg(extract(day from tanggal)::int order by tanggal) hr
                 from sl where tanggal between v_start and v_end and (qty_ship > 0 or rp_ship > 0) group by kode) q),
    'sl_harian', (select coalesce(jsonb_object_agg(q.d, jsonb_build_object('toko', q.n, 'qty', q.qty, 'rp', q.rp)), '{}') from (
               select extract(day from tanggal)::int d, count(*) n, sum(qty_ship) qty, sum(rp_ship) rp
                 from sl where tanggal between v_start and v_end and (qty_ship > 0 or rp_ship > 0) group by 1) q),
    'sl_terakhir', (select max(tanggal) from sl),
    'tidak_dikenal', (select coalesce(jsonb_agg(q.kode order by q.kode), '[]') from (
               select distinct s.kode from sl s left join toko t on t.kode = s.kode
                where s.tanggal between v_start and v_end and t.kode is null) q),
    'geser', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'mulai', mulai, 'hari', hari, 'branch', branch,
               'kode_list', kode_list, 'ket', ket, 'oleh', oleh, 'dibuat', dibuat) order by id), '[]')
               from geser where mulai between v_start and v_end),
    'upload', (select coalesce(jsonb_agg(jsonb_build_object('waktu', waktu, 'oleh', oleh, 'file', nama_file,
               'baris', jml_baris, 'min', tgl_min, 'max', tgl_max) order by id desc), '[]')
               from (select * from sl_upload order by id desc limit 8) u)
  ) into res;
  return res;
end $$;

-- ON / OFF toko (satu atau banyak)
create or replace function toko_aktif(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int; v boolean := (p->>'aktif')::boolean; ks text[];
begin
  perform fn_perlu('editor');
  ks := array(select jsonb_array_elements_text(p->'kodes'));
  update toko set aktif = v, diubah = now() where kode = any(ks) and aktif is distinct from v;
  get diagnostics n = row_count;
  perform fn_log(case when v then 'TOKO_ON' else 'TOKO_OFF' end, case when array_length(ks,1)=1 then ks[1] end,
                 jsonb_build_object('jumlah', n, 'kodes', case when array_length(ks,1) <= 20 then to_jsonb(ks) end));
  return jsonb_build_object('berubah', n);
end $$;

-- Atur hari kirim (1=Senin..7=Minggu), berlaku mulai tanggal tertentu, untuk 1 atau banyak toko
create or replace function hari_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hs smallint[]; ks text[]; mulai date := coalesce((p->>'berlaku_mulai')::date, date '2000-01-01');
begin
  perform fn_perlu('editor');
  hs := array(select distinct x::smallint from jsonb_array_elements_text(p->'hari') x order by 1);
  ks := array(select jsonb_array_elements_text(p->'kodes'));
  if coalesce(array_length(hs,1),0) = 0 or hs[1] < 1 or hs[array_length(hs,1)] > 7 then
    raise exception 'Pilih minimal 1 hari kirim (Senin-Minggu)'; end if;
  if coalesce(array_length(ks,1),0) = 0 then raise exception 'Toko belum dipilih'; end if;
  insert into hari_kirim(kode, berlaku_mulai, hari)
    select t.kode, mulai, hs from toko t where t.kode = any(ks)
    on conflict (kode, berlaku_mulai) do update set hari = excluded.hari;
  update toko set diubah = now() where kode = any(ks);
  perform fn_log('HARI_KIRIM', case when array_length(ks,1)=1 then ks[1] end,
                 jsonb_build_object('hari', hs, 'mulai', mulai, 'jumlah_toko', array_length(ks,1)));
  return jsonb_build_object('toko', array_length(ks,1));
end $$;

-- Tambah / ubah info toko
create or replace function toko_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text := upper(trim(p->>'kode')); br text := upper(trim(p->>'branch')); hs smallint[];
        baru boolean := coalesce((p->>'baru')::boolean, false);
begin
  perform fn_perlu('editor');
  if k !~ '^[A-Z0-9._-]{2,12}$' then raise exception 'Kode toko hanya huruf/angka (2-12 karakter)'; end if;
  if coalesce(trim(p->>'nama'),'') = '' then raise exception 'Nama toko wajib diisi'; end if;
  if br = '' then raise exception 'Branch wajib diisi'; end if;
  if baru and exists(select 1 from toko where kode = k) then raise exception 'Kode % sudah terdaftar', k; end if;
  insert into branch(nama) values (br) on conflict do nothing;
  insert into toko(kode, ins, nama, branch, grup, ket)
    values (k, upper(trim(p->>'ins')), trim(p->>'nama'), br, nullif(upper(trim(p->>'grup')),''), nullif(trim(p->>'ket'),''))
  on conflict (kode) do update set ins = excluded.ins, nama = excluded.nama, branch = excluded.branch,
       grup = excluded.grup, ket = excluded.ket, diubah = now();
  if baru then
    hs := array(select distinct x::smallint from jsonb_array_elements_text(coalesce(p->'hari','[]')) x order by 1);
    if coalesce(array_length(hs,1),0) = 0 then
      select g.hari into hs from grup g where g.nama = upper(trim(p->>'grup'));
    end if;
    if coalesce(array_length(hs,1),0) = 0 then raise exception 'Pilih hari kirim atau isi group yang sudah ada'; end if;
    insert into hari_kirim(kode, berlaku_mulai, hari)
      values (k, coalesce((p->>'berlaku_mulai')::date, date '2000-01-01'), hs);
  end if;
  perform fn_log(case when baru then 'TOKO_BARU' else 'TOKO_UBAH' end, k, p);
  return jsonb_build_object('kode', k);
end $$;

-- Geser jadwal: pratinjau (tidak menyimpan)
create or replace function geser_preview(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare per text := to_char((p->>'mulai')::date, 'YYYY-MM'); res jsonb;
begin
  perform fn_perlu('viewer');
  with a as materialized (select * from fn_plan(per)),
       b as materialized (select * from fn_plan(per, p)),
       da as (select extract(day from tgl)::int d, count(*) n from a group by 1),
       db as (select extract(day from tgl)::int d, count(*) n from b group by 1),
       ch as (select kode from (select kode, tgl from a except select kode, tgl from b) q
              union select kode from (select kode, tgl from b except select kode, tgl from a) q2)
  select jsonb_build_object(
     'sebelum', (select coalesce(jsonb_object_agg(d, n), '{}') from da),
     'sesudah', (select coalesce(jsonb_object_agg(d, n), '{}') from db),
     'toko', (select count(*) from ch)) into res;
  return res;
end $$;

create or replace function geser_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pv jsonb; v_id bigint;
begin
  perform fn_perlu('editor');
  if (p->>'hari')::int not between 1 and 14 then raise exception 'Geser 1 sampai 14 hari'; end if;
  pv := geser_preview(p);
  if (pv->>'toko')::int = 0 then raise exception 'Tidak ada toko yang terdampak oleh geser ini'; end if;
  insert into geser(mulai, hari, branch, kode_list, ket, oleh)
  values ((p->>'mulai')::date, (p->>'hari')::int, nullif(p->>'branch',''),
          case when jsonb_typeof(p->'kode_list') = 'array' and jsonb_array_length(p->'kode_list') > 0
               then array(select jsonb_array_elements_text(p->'kode_list')) end,
          nullif(p->>'ket',''), (select username from profil where id = auth.uid()))
  returning geser.id into v_id;
  perform fn_log('GESER_TAMBAH', null, p || jsonb_build_object('id', v_id, 'toko', pv->'toko'));
  return jsonb_build_object('id', v_id, 'toko', (pv->>'toko')::int);
end $$;

create or replace function geser_hapus(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform fn_perlu('editor');
  delete from geser where id = (p->>'id')::bigint;
  perform fn_log('GESER_HAPUS', null, p);
  return '{}'::jsonb;
end $$;

-- Upload SL (3 langkah supaya file besar aman): mulai -> tambah (berulang) -> selesai
create or replace function sl_mulai(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform fn_perlu('editor');
  delete from sl where tanggal in (select jsonb_array_elements_text(p->'tanggal')::date);
  return '{}'::jsonb;
end $$;

-- baris: [tanggal, kode, qty_pb, qty_pick, qty_ship, rp_pb, rp_pick, rp_ship]
create or replace function sl_tambah(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform fn_perlu('editor');
  insert into sl(tanggal, kode, qty_pb, qty_pick, qty_ship, rp_pb, rp_pick, rp_ship)
  select (r->>0)::date, upper(trim(r->>1)), (r->>2)::int, (r->>3)::int, (r->>4)::int,
         (r->>5)::bigint, (r->>6)::bigint, (r->>7)::bigint
    from jsonb_array_elements(p->'rows') r
  on conflict (tanggal, kode) do update set qty_pb = excluded.qty_pb, qty_pick = excluded.qty_pick,
       qty_ship = excluded.qty_ship, rp_pb = excluded.rp_pb, rp_pick = excluded.rp_pick, rp_ship = excluded.rp_ship;
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;

create or replace function sl_selesai(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare unk jsonb;
begin
  perform fn_perlu('editor');
  insert into sl_upload(oleh, nama_file, jml_baris, tgl_min, tgl_max)
  values ((select username from profil where id = auth.uid()), p->>'file', (p->>'baris')::int,
          (p->>'min')::date, (p->>'max')::date);
  select coalesce(jsonb_agg(q.kode order by q.kode), '[]') into unk from (
    select distinct s.kode from sl s left join toko t on t.kode = s.kode
     where s.tanggal between (p->>'min')::date and (p->>'max')::date and t.kode is null) q;
  perform fn_log('UPLOAD_SL', null, p || jsonb_build_object('tidak_dikenal', jsonb_array_length(unk)));
  return jsonb_build_object('tidak_dikenal', unk);
end $$;

-- Pengguna & riwayat (admin)
create or replace function profil_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_perlu('admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'username', username, 'role', role, 'aktif', aktif,
          'email', (select email from auth.users u where u.id = profil.id)) order by username), '[]') from profil);
end $$;

create or replace function profil_simpan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid;
begin
  perform fn_perlu('admin');
  if p->>'role' not in ('admin','editor','viewer') then raise exception 'Peran tidak valid'; end if;
  if v_id = auth.uid() and (p->>'role' <> 'admin' or not (p->>'aktif')::boolean) then
    raise exception 'Tidak bisa menurunkan atau menonaktifkan akun sendiri'; end if;
  update profil set role = p->>'role', aktif = (p->>'aktif')::boolean where profil.id = v_id;
  perform fn_log('PENGGUNA', null, p);
  return '{}'::jsonb;
end $$;

create or replace function riwayat_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_perlu('viewer');
  return (select coalesce(jsonb_agg(jsonb_build_object('waktu', waktu, 'oleh', oleh, 'aksi', aksi, 'kode', kode, 'detail', detail)
          order by id desc), '[]') from (select * from riwayat order by id desc limit 300) r);
end $$;

-- ---------- 6. IZIN EKSEKUSI ------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function app_me(), app_state(jsonb), toko_aktif(jsonb), hari_simpan(jsonb), toko_simpan(jsonb),
  geser_preview(jsonb), geser_simpan(jsonb), geser_hapus(jsonb), sl_mulai(jsonb), sl_tambah(jsonb), sl_selesai(jsonb),
  profil_list(), profil_simpan(jsonb), riwayat_list(jsonb) to authenticated;
