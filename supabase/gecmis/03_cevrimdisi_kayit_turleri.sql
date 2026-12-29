-- =====================================================================
-- HayatNFC · access_audit işlem türleri (çevrimdışı kayıtlar dahil)
-- Saha cihazı internetsiz okumaları internet gelince bu tabloya gönderir.
-- Önceki "access_audit_action_check" düzeltmesinin yerini alır. Tekrar çalıştırmak güvenlidir.
-- =====================================================================
alter table public.access_audit drop constraint if exists access_audit_action_check;
alter table public.access_audit add constraint access_audit_action_check
  check (action in ('etiket_okundu', 'etiket_bulunamadi', 'etiket_baglandi', 'etiket_iptal',
                    'cevrimdisi_okundu', 'cevrimdisi_bulunamadi'))
  not valid;

-- Çevrimdışı okumalar saha cihazının PIN'iyle yapılır; görevli hesabı yoktur.
-- Bu yüzden bu kayıtlarda staff_user_id boş kalabilmelidir (zaten boş olabiliyorsa değişiklik olmaz).
alter table public.access_audit alter column staff_user_id drop not null;
