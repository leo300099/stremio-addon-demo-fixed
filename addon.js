const { addonBuilder } = require('stremio-addon-sdk');
const axios = require('axios');
const { findMagnets } = require('./limetorrents');

const manifest = {
  id: 'com.leon.publicdomain',
  version: '1.2.0',
  name: 'Public Domain + LimeTorrents (Demo)',
  description: 'Sample catalog + streams (Big Buck Bunny) + LimeTorrents search',
  types: ['movie', 'series'],
  catalogs: [{
    type: 'movie',
    id: 'publicdomain',
    name: 'Public Domain Demo',
    extra: [{ name: 'search', isRequired: false }]
  }],
  resources: [
    'catalog',
    { name: 'stream', types: ['movie', 'series'], idPrefixes: ['tt'] }
  ]
};

const builder = new addonBuilder(manifest);
const METAHUB_URL = "https://images.metahub.space";

// Minimal demo dataset (always returns for Big Buck Bunny)
const dataset = {
  "tt1254207": { name: "Big Buck Bunny", type: "movie", url: "http://distribution.bbb3d.renderfarming.net/video/mp4/bbb_sunflower_1080p_30fps_normal.mp4" }
};

function toMetaPreview(imdbId) {
  return {
    id: imdbId,
    type: 'movie',
    name: dataset[imdbId].name,
    poster: `${METAHUB_URL}/poster/medium/${imdbId}/img`,
  };
}

// Catalog (with optional search support via extra.search)
builder.defineCatalogHandler(async ({ type, id, extra }) => {
  let metas = Object.keys(dataset).map(toMetaPreview);
  if (extra && extra.search) {
    const q = String(extra.search).toLowerCase();
    metas = metas.filter(m => m.name.toLowerCase().includes(q));
  }
  return { metas };
});

// Fetch title/year from Cinemeta to craft a search query
async function getTitleAndYear({ type, id }) {
  const parts = String(id).split(':');
  const imdb = parts[0];
  const metaUrl = `https://v3-cinemeta.strem.io/meta/${type}/${imdb}.json`;
  const { data } = await axios.get(metaUrl, { timeout: 10000 });
  const meta = data && data.meta || {};
  const name = meta && (meta.name || meta.title) || imdb;
  const year = meta && meta.year ? String(meta.year) : '';
  let episodeTag = '';
  if (type === 'series' && parts.length === 3) {
    const s = parts[1].padStart(2, '0');
    const e = parts[2].padStart(2, '0');
    episodeTag = ` S${s}E${e}`;
  }
  const query = `${name} ${year}${episodeTag}`.trim();
  return { name, year, query };
}

// Streams handler: demo direct MP4 + LimeTorrents magnets
builder.defineStreamHandler(async ({ type, id }) => {
  console.log('[stream] request', { type, id });
  const streams = [];

  // Demo: always return a working stream for Big Buck Bunny
  if (dataset[id] && dataset[id].url) {
    streams.push({ url: dataset[id].url, title: 'Direct MP4 (Demo)' });
  }

  try {
    const { query } = await getTitleAndYear({ type, id });
    const magnets = await findMagnets(query, 6);
    magnets.forEach(m => {
      streams.push({ url: m.magnet, title: `LT: ${m.title}` });
    });
  } catch (err) {
    console.warn('[stream] LimeTorrents lookup failed:', err.message);
  }

  console.log('[stream] respond', { count: streams.length });
  return { streams };
});

module.exports = builder.getInterface();
