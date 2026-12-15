import { chromium } from 'playwright';

const TWITTER_EPOCH_MS = 1288834974657n;

export function snowflakeToDate(tweetId) {
  // Tweet ID X adalah Snowflake 64-bit; 42 bit teratas menyimpan timestamp milidetik sejak epoch Twitter
  const ms = (BigInt(tweetId) >> 22n) + TWITTER_EPOCH_MS;
  return new Date(Number(ms));
}

export function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addOneDay(dateStr) {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function buildSearchUrl({ keyword, startDate, endDate, lang }) {
  // Operator until: di X bersifat eksklusif, jadi tambah 1 hari agar tanggal akhir ikut terambil
  const parts = [keyword.trim(), `since:${startDate}`, `until:${addOneDay(endDate)}`];
  if (lang?.trim()) parts.push(`lang:${lang.trim()}`);

  const params = new URLSearchParams({
    q: parts.join(' '),
    src: 'typed_query',
    f: 'live',
  });
  return `https://x.com/search?${params.toString()}`;
}

async function extractTweetsFromDom(page, keyword) {
  const raw = await page.$$eval('article', (articles) =>
    articles.map((el) => {
      const timeEl = el.querySelector('time');
      const statusLink =
        timeEl?.closest('a') ||
        [...el.querySelectorAll('a[href*="/status/"]')].find((a) =>
          /\/[^/]+\/status\/\d+$/.test((a.getAttribute('href') || '').split('?')[0])
        ) ||
        el.querySelector('a[href*="/status/"]');
      const href = statusLink?.getAttribute('href') || '';
      const match = href.match(/\/([^/]+)\/status\/(\d+)/);

      const textEl = el.querySelector('[data-testid="tweetText"]') || el.querySelector('div[lang]');
      const lines = (el.innerText || '').split('\n').map((l) => l.trim()).filter(Boolean);
      const displayName =
        el.querySelector('[data-testid="User-Name"] span')?.textContent?.trim() || lines[0] || '';
      const content = textEl?.innerText?.trim() || lines.slice(3).join('\n');

      const parseCount = (testId, ariaKeyword) => {
        const node =
          el.querySelector(`[data-testid="${testId}"]`) ||
          el.querySelector(`button[aria-label*="${ariaKeyword}" i]`);
        const txt = node?.textContent?.trim() || node?.getAttribute('aria-label') || '';
        const m = txt.match(/([\d.,]+)\s*([KMB])?/i);
        if (!m) return 0;
        const num = parseFloat(m[1].replace(/,/g, ''));
        if (Number.isNaN(num)) return 0;
        const mult = { k: 1_000, m: 1_000_000, b: 1_000_000_000 }[(m[2] || '').toLowerCase()] || 1;
        return Math.round(num * mult);
      };

      return {
        tweet_id: match?.[2] || null,
        username: match?.[1] || 'unknown',
        display_name: displayName,
        content,
        datetime: timeEl?.getAttribute('datetime') || null,
        likes: parseCount('like', 'like'),
        retweets: parseCount('retweet', 'repost'),
        replies: parseCount('reply', 'repl'),
      };
    })
  );

  return raw
    .filter((t) => t.tweet_id)
    .map((t) => ({
      tweet_id: t.tweet_id,
      keyword,
      username: t.username,
      display_name: t.display_name,
      content: t.content,
      tweet_date: t.datetime ? new Date(t.datetime) : snowflakeToDate(t.tweet_id),
      likes: t.likes,
      retweets: t.retweets,
      replies: t.replies,
      tweet_url: `https://x.com/${t.username}/status/${t.tweet_id}`,
    }));
}

export async function scrapeTweets({
  keyword,
  startDate,
  endDate,
  lang,
  maxTweets = null,
  authToken,
  headless = false,
  onNeedLogin,
  onProgress,
}) {
  const limit = maxTweets || Infinity;
  const searchUrl = buildSearchUrl({ keyword, startDate, endDate, lang });
  const collected = new Map();

  const browser = await chromium.launch({
    headless,
    args: ['--disable-blink-features=AutomationControlled'],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
    });

    if (authToken) {
      await context.addCookies([
        { name: 'auth_token', value: authToken, domain: '.x.com', path: '/', secure: true, httpOnly: true },
        { name: 'auth_token', value: authToken, domain: '.twitter.com', path: '/', secure: true, httpOnly: true },
      ]);
    }

    const page = await context.newPage();

    if (authToken) {
      // Kunjungi x.com dulu agar cookie sesi (ct0) terbentuk sebelum membuka pencarian
      await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(2000);
    }

    await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('article', { timeout: 15000 }).catch(() => {});

    if (page.url().includes('/login') || page.url().includes('/i/flow/login')) {
      if (headless) {
        throw new Error('TWITTER_AUTH_TOKEN tidak valid atau kedaluwarsa. Perbarui token di .env atau jalankan tanpa HEADLESS=true.');
      }
      if (onNeedLogin) {
        await onNeedLogin();
        await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForSelector('article', { timeout: 15000 }).catch(() => {});
      }
    }

    let idleScrolls = 0;
    while (collected.size < limit && idleScrolls < 4) {
      const before = collected.size;

      for (const tweet of await extractTweetsFromDom(page, keyword)) {
        if (!collected.has(tweet.tweet_id) && collected.size < limit) {
          collected.set(tweet.tweet_id, tweet);
        }
      }

      if (onProgress) onProgress(collected.size, maxTweets);
      if (collected.size >= limit) break;

      await page.evaluate(() => window.scrollBy(0, document.body.scrollHeight));
      await page.waitForTimeout(2500);

      if (collected.size === before) {
        idleScrolls += 1;
      } else {
        idleScrolls = 0;
      }
    }

    const results = [...collected.values()];
    return {
      searchUrl,
      tweets: maxTweets ? results.slice(0, maxTweets) : results,
    };
  } finally {
    await browser.close();
  }
}
