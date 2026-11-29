# Push Notification — Panduan Setup

App ini menghantar notifikasi untuk setiap kemas kini:
jualan, belanja, cash masuk/keluar, stok (baki, item baru, limit, reset) dan mesej chat.

Ada **dua lapisan**:

| Lapisan | Bila berfungsi | Perlu setup? |
|---|---|---|
| Notifikasi dalam app | App dibuka, atau berjalan di latar (tab/app belum ditutup) | Tidak — terus berfungsi |
| Push sebenar (FCM) | Walaupun app ditutup sepenuhnya / telefon dikunci | Ya — ikut langkah di bawah |

Setiap pengguna perlu tekan **🔔 Notifikasi → Aktifkan Notifikasi** sekali di setiap peranti.

---

## 1. Hos app melalui HTTPS

Notifikasi dan service worker **tidak berfungsi** bila fail dibuka terus (`file://`).
Hos folder ini (cth. Vercel, Netlify, Firebase Hosting, GitHub Pages) supaya
fail berikut berada di folder yang sama dengan `index.html`:

```
index.html  service-worker.js  manifest.webmanifest
icon-192.png  icon-512.png  apple-touch-icon.png  badge-72.png
```

**iPhone / iPad:** push hanya berfungsi selepas app di-install ke Home Screen
(Safari → Share 📤 → *Add to Home Screen*), iOS 16.4 ke atas. Buka app dari Home Screen,
kemudian aktifkan notifikasi.

## 2. Peraturan Realtime Database

Tambah dua laluan ini dalam **Firebase Console → Realtime Database → Rules**
(gabungkan dengan peraturan sedia ada, jangan buang yang lain):

```json
"notifications": { ".read": "auth != null", ".write": "auth != null" },
"pushTokens":    { ".read": false, "$token": { ".write": "auth != null" } }
```

## 3. Kunci Web Push (VAPID)

1. Firebase Console → ⚙️ **Project settings** → tab **Cloud Messaging**.
2. Bahagian **Web Push certificates** → **Generate key pair**.
3. Salin kunci (bermula dengan `B...`) dan tampal dalam `index.html`:

```js
const FCM_VAPID_KEY = 'BXXXXXXXXXXXXXXXXXXXXXXXX...';
```

Kunci ini kunci **awam** — selamat diletakkan dalam kod.

## 4. Deploy Cloud Function (penghantar push)

Perlu Firebase pelan **Blaze** (bayar ikut guna; penggunaan kedai kecil biasanya dalam had percuma).

### Cara A — Automatik melalui GitHub (disyorkan, tiada pemasangan)

Workflow `.github/workflows/deploy-functions.yml` deploy function setiap kali
fail dalam `functions/` berubah di branch `main`, atau bila dijalankan manual.

1. **Cipta kunci service account**
   - Buka https://console.cloud.google.com/iam-admin/serviceaccounts?project=bulanan-sale
   - Tekan **+ Create service account** → nama: `github-deploy` → **Create and continue**
   - Role: **Editor** → **Continue** → **Done**
   - Tekan akaun `github-deploy` → tab **Keys** → **Add key → Create new key → JSON** → fail `.json` dimuat turun
2. **Simpan sebagai secret GitHub**
   - Repo GitHub → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Secret: buka fail `.json` tadi, salin **semua** kandungannya, tampal → **Add secret**
   - Padam fail `.json` dari komputer selepas itu (jangan kongsi / commit fail ini).
3. **Jalankan deploy**
   - Repo GitHub → tab **Actions** → **Deploy Push Function** → **Run workflow**
   - Tunggu tanda ✅ hijau (2–4 minit). Deploy pertama kali mungkin gagal kerana API
     baru diaktifkan — tunggu 2 minit dan **Re-run**.

### Cara B — Manual dari komputer

```bash
npm install -g firebase-tools
firebase login
cd functions && npm install && cd ..
firebase deploy --only functions
```

Function `pushOnUpdate` (`functions/index.js`) akan:
- dicetuskan setiap kali rekod baru masuk ke `/notifications`,
- hantar push ke semua peranti dalam `/pushTokens` **kecuali** orang yang buat kemas kini,
- ikut pilihan kategori setiap peranti (Jualan / Belanja / Cash / Stok / Mesej),
- buang token peranti yang sudah tidak sah.

## Uji

1. Buka app di telefon A dan B (akaun berbeza), aktifkan notifikasi di kedua-duanya.
2. Tekan **🧪 Uji** — notifikasi ujian patut muncul.
3. Tutup app di telefon B, kemudian simpan jualan di telefon A — telefon B patut terima push.
