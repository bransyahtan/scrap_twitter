CREATE DATABASE IF NOT EXISTS twitter_scraper
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE twitter_scraper;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
