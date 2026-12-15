# Twitter (X) Advanced Search Scraper + MySQL

Program Node.js (JavaScript) untuk scraping data tweet dari **Twitter Advanced Search** berdasarkan kata kunci dan rentang tanggal (`since:` s.d. `until:`), lalu menyimpannya ke database **MySQL**.

## Prasyarat
- Node.js 20+ (terpasang v24)
- MySQL Server (XAMPP / Laragon / MySQL lokal) dalam keadaan aktif

## Instalasi

```powershell
npm install
npx playwright install chromium
```

Salin `.env.example` menjadi `.env`, lalu sesuaikan kredensial MySQL Anda:

```powershell
Copy-Item .env.example .env
```

Isi `.env`:
```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=twitter_scraper
TWITTER_AUTH_TOKEN=
```

- **Login Manual (paling mudah):** biarkan `TWITTER_AUTH_TOKEN=` kosong. Saat dijalankan, browser Chromium akan terbuka agar Anda login ke X secara manual, lalu tekan `Enter` di terminal.
- **Login Otomatis (headless):** isi `TWITTER_AUTH_TOKEN` dari Chrome DevTools → Application → Cookies → `https://x.com` → nilai cookie `auth_token`.

## Menjalankan Program

```powershell
npm run dev
```

Program akan meminta input interaktif di terminal:
1. Kata kunci pencarian
2. Tanggal awal (`YYYY-MM-DD`)
3. Tanggal akhir (`YYYY-MM-DD`)
4. Bahasa (opsional, misalnya `id`)
5. Maksimal jumlah tweet

Database `twitter_scraper` dan tabel `tweets` dibuat otomatis saat pertama kali dijalankan (skema juga tersedia di `schema.sql`).

## Menjalankan Unit Test

```powershell
npm test
```
