-- =====================================================================
-- HayatNFC · 14) Başkasının açık fotoğrafı görünmüyordu
-- 00–13'ten SONRA canlı projede çalıştırılır. Tekrar çalıştırmak güvenlidir.
--
--   * Supabase'in önbelleği (CDN), gizli bir dosyayı indirmeden önce aynı kişinin
--     yetkisiyle "dosya bilgisi" isteği yapar. 11 yalnızca indirme isteğine izin
--     verdiği için, fotoğraf sahibinden başka herkese "bulunamadı" dönüyordu.
--   * Kimin hangi fotoğrafı görebildiği DEĞİŞMEZ; listeleme ve bağlantı üretme kapalı kalır.
-- =====================================================================

alter policy hayatnfc_foto_izinli_gorur on storage.objects
  using (bucket_id = 'profil-fotograflari'
         and storage.operation() in ('storage.object.get_authenticated', 'object.get_authenticated',
                                     'storage.object.get_authenticated_info', 'object.get_authenticated_info')
         and public.hayatnfc_foto_gorebilir(name));
