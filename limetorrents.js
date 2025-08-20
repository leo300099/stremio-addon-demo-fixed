// Lightweight LimeTorrents scraper (demo)
// Fetches search results and resolves magnet links from detail pages.
const axios = require('axios');
const cheerio = require('cheerio');
const pLimit = require('p-limit');

const BASE = process.env.LIMET_BASE || 'https://www.limetorrents.lol';
const HEADERS = {
  'User-Agent': process.env.SCRAPER_UA || 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9'
};

async function fetchHTML(url) {
  const res = await axios.get(url, { headers: HEADERS, timeout: 15000 });
  return res.data;
}

async function search(query, maxItems = 8) {
  const url = `${BASE}/search/all/${encodeURIComponent(query)}/`;
  const html = await fetchHTML(url);
  const $ = cheerio.load(html);
  const rows = [];
  $('table td:nth-child(1) a').each((_, a) => {
    const href = $(a).attr('href');
    const name = $(a).text().trim();
    if (href && href.startsWith('/') && name) {
      rows.push({ name, href: new URL(href, BASE).toString() });
    }
  });
  return rows.slice(0, maxItems);
}

async function extractMagnet(detailUrl) {
  const html = await fetchHTML(detailUrl);
  const $ = cheerio.load(html);
  const a = $('a[href^="magnet:?xt=urn:btih:"]').first();
  const magnet = a.attr('href') || null;
  return magnet;
}

async function findMagnets(query, limitResults = 5) {
  const items = await search(query, limitResults);
  const limit = pLimit(3);
  const results = await Promise.all(items.map(it => limit(async () => {
    try {
      const magnet = await extractMagnet(it.href);
      if (magnet) return { title: it.name, magnet };
    } catch (_) {}
    return null;
  })));
  return results.filter(Boolean);
}

module.exports = { findMagnets };
