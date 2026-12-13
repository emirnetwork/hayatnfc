# Supabase kurulumu: etiket–profil eşleştirme

Supabase panelinde **SQL Editor → New query** açın. Dosyaları sırayla yapıştırıp **Run** ile çalıştırın.

| Sıra | Dosya | Ne yapar |
|---|---|---|
| 1 | `01_etiket_eslestirme.sql` | Etiket bağlama, okuma, iptal ve erişim kaydı fonksiyonlarını kurar; tablolara doğrudan erişimi kapatır |
| 2 | `02_gorevli_tum_profilleri_gormesin.sql` | Görevlinin herkesin profilini listelemesini sağlayan eski politikaları kaldırır |

İkisi de tekrar çalıştırılabilir. Sonuç ekranında:
- 1. dosyanın sonunda 7 fonksiyon adı listelenmeli.
- 2. dosyanın sonunda yalnızca `hayatnfc_kendi_profilini_...` politikaları kalmalı.

## Görevli ve yönetici atama
Görevli olacak kişi önce sitede normal hesap açıp e-postasını doğrulamalı. Sonra SQL Editor'de:

```sql
-- Görevli (etiket okutup profili görebilir)
insert into public.staff_roles (user_id, role)
select id, 'responder' from auth.users where email = 'gorevli@ornek.com'
on conflict (user_id) do update set role = excluded.role;

-- Yönetici (ayrıca erişim kayıtlarını görür)
insert into public.staff_roles (user_id, role)
select id, 'admin' from auth.users where email = 'yonetici@ornek.com'
on conflict (user_id) do update set role = excluded.role;
```

## Site adresi
Site artık `https://poaqua.github.io/hayatnfc-hackathon/` adresinde yayınlanıyor. E-posta doğrulama bağlantısının bu adrese dönmesi için:
**Authentication → URL Configuration → Redirect URLs** bölümüne bu adresi ekleyin.

## Nasıl çalışır?
1. **Kullanıcı** profilini kaydeder, sonra **Sağlık Profilim → Etiketim** bölümünden etiketini okutup ya da kodunu yazıp bağlar.
2. **Görevli** giriş yapıp etiketi okutur ve yalnızca o kişinin acil profilini görür. Toplu profil listesi yoktur.
3. Her okuma, bağlama ve iptal `access_audit` tablosuna yazılır; kayıtları yalnızca **yönetici** görür.
4. Veritabanında etiket kodunun kendisi değil, SHA-256 hash'i saklanır.
5. Etiket kaybolursa kullanıcı **Etiketimi iptal et** ile onu geçersiz kılar.
