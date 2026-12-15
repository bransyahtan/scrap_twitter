import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { initDb, saveTweets } from './db.js';
import { isValidDate, scrapeTweets } from './scraper.js';

async function askRequired(rl, promptText, validate, errorMessage) {
  while (true) {
    const answer = (await rl.question(promptText)).trim();
    if (validate(answer)) return answer;
    console.log(`  ! ${errorMessage}`);
  }
}

async function main() {
  const rl = createInterface({ input, output });
  let pool;

  try {
    console.log('=== Twitter (X) Advanced Search Scraper ===\n');

    const keyword = await askRequired(
      rl,
      'Kata kunci pencarian                  : ',
      (v) => v.length > 0,
      'Kata kunci tidak boleh kosong.'
    );
    const startDate = await askRequired(
      rl,
      'Tanggal awal (YYYY-MM-DD)             : ',
      isValidDate,
      'Format tanggal tidak valid. Contoh: 2026-01-01'
    );
    const endDate = await askRequired(
      rl,
      'Tanggal akhir (YYYY-MM-DD)            : ',
      (v) => isValidDate(v) && v >= startDate,
      `Tanggal akhir harus valid dan >= ${startDate}.`
    );
    const lang = (await rl.question('Bahasa (opsional, misal id)           : ')).trim();
    const maxInput = (await rl.question('Maksimal tweet (kosongkan = semua)    : ')).trim();
    const maxTweets = maxInput ? Number(maxInput) : null;

    if (maxTweets !== null && (!Number.isInteger(maxTweets) || maxTweets <= 0)) {
      throw new Error('Maksimal tweet harus berupa bilangan bulat positif.');
    }

    console.log('\nMenghubungkan ke MySQL...');
    pool = await initDb();
    console.log('Database MySQL siap.');

    const authToken = process.env.TWITTER_AUTH_TOKEN?.trim() || '';
    const headless = process.env.HEADLESS === 'true';
    console.log(
      authToken
        ? `\nMemulai scraping dengan TWITTER_AUTH_TOKEN (${headless ? 'headless' : 'browser terlihat'})...`
        : '\nMembuka browser untuk scraping (mode manual login)...'
    );

    const { searchUrl, tweets } = await scrapeTweets({
      keyword,
      startDate,
      endDate,
      lang,
      maxTweets,
      authToken,
      headless,
      onNeedLogin: async () => {
        console.log('\nSilakan login ke akun X/Twitter pada jendela browser yang terbuka.');
        await rl.question('Setelah berhasil login, tekan [Enter] di sini untuk lanjut...');
      },
      onProgress: (count, target) => {
        const label = target ? `${count}/${target}` : `${count}`;
        process.stdout.write(`\rTweet terkumpul: ${label}`);
      },
    });

    console.log(`\n\nURL Advanced Search : ${searchUrl}`);
    console.log(`Total tweet didapat : ${tweets.length}`);

    if (tweets.length === 0) {
      console.log('Tidak ada tweet yang ditemukan untuk query dan periode tersebut.');
      return;
    }

    const saved = await saveTweets(pool, tweets);
    console.log(`Tersimpan ke MySQL  : ${saved} tweet (tabel: tweets)`);
  } finally {
    rl.close();
    if (pool) await pool.end();
  }
}

main().catch((err) => {
  console.error(`\nError: ${err.message}`);
  process.exit(1);
});
