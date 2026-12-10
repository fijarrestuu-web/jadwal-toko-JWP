// Isi dua nilai ini dari Supabase: Project Settings > API
// (anon key memang boleh publik; data tetap terkunci oleh login + aturan di database)
window.APP_CONFIG = {
  SUPABASE_URL: 'https://XXXXXXXX.supabase.co',
  SUPABASE_ANON_KEY: 'isi_dengan_anon_public_key',
  LOGIN_DOMAIN: '@outboundpro.app',   // username "budi" masuk sebagai budi@outboundpro.app
  NAMA_DC: 'SS08 - WH Fresh Padalarang'
};
