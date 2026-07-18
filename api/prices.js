import { Redis } from '@upstash/redis'

// Initialize Upstash Redis
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL || '',
  token: process.env.UPSTASH_REDIS_REST_TOKEN || '',
})

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'

async function fetchAssetPrice(ticker) {
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1m&range=1d`, {
      headers: { 'User-Agent': USER_AGENT }
    });
    if (!res.ok) throw new Error(`Yahoo Finance error for ${ticker}: ${res.statusText}`);
    const data = await res.json();
    const result = data.chart?.result?.[0];
    if (!result) throw new Error(`No data found for ${ticker}`);
    
    const current = result.meta?.regularMarketPrice;
    const previousClose = result.meta?.previousClose || result.meta?.chartPreviousClose || current;
    
    return { current, previousClose };
  } catch (error) {
    console.error(`Error fetching ${ticker}:`, error);
    throw error;
  }
}

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(450).json({ error: 'Method not allowed' });
  }

  // Check if Upstash Redis credentials are set
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return res.status(500).json({ error: 'Redis credentials are not configured in environment.' });
  }

  try {
    // 1. Check Upstash Redis Cache first
    const cacheKey = 'prices:cache';
    const cachedData = await redis.get(cacheKey);

    if (cachedData) {
      // Add a header or metadata showing it's cached
      return res.status(200).json({
        ...cachedData,
        source: 'cache'
      });
    }

    // 2. Fetch fresh prices if cache is stale or missing
    const [goldData, silverData, usdinrData, crudeData] = await Promise.all([
      fetchAssetPrice('GC=F'),       // Gold (USD per troy oz)
      fetchAssetPrice('SI=F'),       // Silver (USD per troy oz)
      fetchAssetPrice('USDINR=X'),   // USD to INR Exchange Rate
      fetchAssetPrice('CL=F'),       // Crude Oil (USD per barrel)
    ]);

    const usdinr = usdinrData.current;
    const usdinr_open = usdinrData.previousClose;

    // Conversions
    // 1 troy ounce = 31.1034768 grams
    const ozToGrams = 31.1034768;

    // Gold 24K per 10g in INR
    const gold24k = parseFloat(((goldData.current / ozToGrams) * 10 * usdinr).toFixed(2));
    const gold24k_open = parseFloat(((goldData.previousClose / ozToGrams) * 10 * usdinr_open).toFixed(2));

    // Gold 22K per 10g in INR (22/24 purity of 24K)
    const gold22k = parseFloat((gold24k * 22 / 24).toFixed(2));
    const gold22k_open = parseFloat((gold24k_open * 22 / 24).toFixed(2));

    // Silver per 1kg in INR
    const silver = parseFloat(((silverData.current / ozToGrams) * 1000 * usdinr).toFixed(2));
    const silver_open = parseFloat(((silverData.previousClose / ozToGrams) * 1000 * usdinr_open).toFixed(2));

    // Crude Oil WTI per barrel
    const crudeoil_usd = parseFloat(crudeData.current.toFixed(2));
    const crudeoil_usd_open = parseFloat(crudeData.previousClose.toFixed(2));
    const crudeoil_inr = parseFloat((crudeoil_usd * usdinr).toFixed(2));
    const crudeoil_inr_open = parseFloat((crudeoil_usd_open * usdinr_open).toFixed(2));

    // Calculate Indian Standard Time (IST) Date Key (UTC+5:30)
    const now = new Date();
    const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
    const dateKey = istTime.toISOString().split('T')[0]; // YYYY-MM-DD

    const openingKey = `prices:opening:${dateKey}`;
    
    // 3. Get or Set the opening prices for today
    let openingPrices = await redis.get(openingKey);
    if (!openingPrices) {
      openingPrices = {
        gold24k: gold24k_open,
        gold22k: gold22k_open,
        silver: silver_open,
        usdinr: usdinr_open,
        crudeoil: crudeoil_usd_open,
        timestamp: Date.now()
      };
      await redis.set(openingKey, openingPrices, { ex: 86400 * 2 }); // Keep for 2 days
    }

    const payload = {
      timestamp: Date.now(),
      prices: {
        gold24k,
        gold22k,
        silver,
        usdinr: parseFloat(usdinr.toFixed(4)),
        crudeoil: crudeoil_usd,
        crudeoil_inr,
        gold_usd: parseFloat(goldData.current.toFixed(2)),
        silver_usd: parseFloat(silverData.current.toFixed(2))
      },
      opening: {
        gold24k: openingPrices.gold24k,
        gold22k: openingPrices.gold22k,
        silver: openingPrices.silver,
        usdinr: openingPrices.usdinr,
        crudeoil: openingPrices.crudeoil,
      },
      source: 'live'
    };

    // 4. Cache the payload in Upstash Redis for 5 minutes (300 seconds)
    await redis.set(cacheKey, payload, { ex: 300 });

    return res.status(200).json(payload);
  } catch (error) {
    console.error('API prices error:', error);
    return res.status(500).json({ error: 'Failed to fetch price data', details: error.message });
  }
}
