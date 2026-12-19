import mysql from 'mysql2/promise';

function toMysqlDatetime(date) {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export async function initDb() {
  const host = process.env.DB_HOST || 'localhost';
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'twitter_scraper';

  if (!/^[a-zA-Z0-9_]+$/.test(database)) {
    throw new Error(`Nama database tidak valid: ${database}`);
  }

  const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(host);
  const authOptions = isLocalHost ? { allowPublicKeyRetrieval: true } : {};

  const conn = await mysql.createConnection({ host, port, user, password, ...authOptions });
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await conn.end();
  }

  const pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 5,
    ...authOptions,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tweets (
      tweet_id VARCHAR(64) PRIMARY KEY,
      keyword VARCHAR(255) NOT NULL,
      username VARCHAR(100) NOT NULL,
      display_name VARCHAR(255),
      content TEXT NOT NULL,
      tweet_date DATETIME NOT NULL,
      likes INT NOT NULL DEFAULT 0,
      retweets INT NOT NULL DEFAULT 0,
      replies INT NOT NULL DEFAULT 0,
      tweet_url VARCHAR(500) NOT NULL,
      scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_keyword_date (keyword, tweet_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  return pool;
}

export async function saveTweets(pool, tweets) {
  if (!tweets.length) return 0;

  const rows = tweets.map((t) => [
    t.tweet_id,
    t.keyword,
    t.username,
    t.display_name,
    t.content,
    toMysqlDatetime(t.tweet_date),
    t.likes,
    t.retweets,
    t.replies,
    t.tweet_url,
  ]);

  const sql = `
    INSERT INTO tweets
      (tweet_id, keyword, username, display_name, content, tweet_date, likes, retweets, replies, tweet_url)
    VALUES ?
    ON DUPLICATE KEY UPDATE
      likes = VALUES(likes),
      retweets = VALUES(retweets),
      replies = VALUES(replies),
      scraped_at = CURRENT_TIMESTAMP
  `;

  const batchSize = 500;
  for (let i = 0; i < rows.length; i += batchSize) {
    await pool.query(sql, [rows.slice(i, i + batchSize)]);
  }
  return rows.length;
}
