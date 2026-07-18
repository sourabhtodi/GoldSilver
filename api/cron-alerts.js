import { Redis } from '@upstash/redis'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL || '',
  token: process.env.UPSTASH_REDIS_REST_TOKEN || '',
})

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'

async function fetchAssetPrice(ticker) {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1m&range=1d`, {
    headers: { 'User-Agent': USER_AGENT }
  });
  if (!res.ok) throw new Error(`Yahoo Finance error for ${ticker}`);
  const data = await res.json();
  const result = data.chart?.result?.[0];
  if (!result) throw new Error(`No data found for ${ticker}`);
  const current = result.meta?.regularMarketPrice;
  const previousClose = result.meta?.previousClose || result.meta?.chartPreviousClose || current;
  return { current, previousClose };
}

async function sendTelegramMessage(token, chatId, text) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown'
      })
    });
  } catch (error) {
    console.error(`Failed to send Telegram message to ${chatId}:`, error);
  }
}

export default async function handler(req, res) {
  // Respect Vercel cron security (or allow execution for debugging/manual trigger)
  // Vercel sets a special header for cron requests: `x-vercel-cron: true`
  // We will allow manual triggers too for testing.

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return res.status(500).json({ error: 'TELEGRAM_BOT_TOKEN is not configured.' });
  }

  try {
    // 1. Fetch fresh prices
    const [goldData, silverData, usdinrData, crudeData] = await Promise.all([
      fetchAssetPrice('GC=F'),
      fetchAssetPrice('SI=F'),
      fetchAssetPrice('USDINR=X'),
      fetchAssetPrice('CL=F'),
    ]);

    const usdinr = usdinrData.current;
    const usdinr_open = usdinrData.previousClose;
    const ozToGrams = 31.1034768;

    // Convert prices
    const currentPrices = {
      gold24k: parseFloat(((goldData.current / ozToGrams) * 10 * usdinr).toFixed(2)),
      gold22k: parseFloat((((goldData.current / ozToGrams) * 10 * usdinr) * 22 / 24).toFixed(2)),
      silver: parseFloat(((silverData.current / ozToGrams) * 1000 * usdinr).toFixed(2)),
      usdinr: parseFloat(usdinr.toFixed(4)),
      crudeoil: parseFloat(crudeData.current.toFixed(2))
    };

    const openPrices = {
      gold24k: parseFloat(((goldData.previousClose / ozToGrams) * 10 * usdinr_open).toFixed(2)),
      gold22k: parseFloat((((goldData.previousClose / ozToGrams) * 10 * usdinr_open) * 22 / 24).toFixed(2)),
      silver: parseFloat(((silverData.previousClose / ozToGrams) * 1000 * usdinr_open).toFixed(2)),
      usdinr: parseFloat(usdinr_open.toFixed(4)),
      crudeoil: parseFloat(crudeData.previousClose.toFixed(2))
    };

    // Calculate Indian Standard Time (IST) Date Key (UTC+5:30)
    const now = new Date();
    const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
    const dateKey = istTime.toISOString().split('T')[0];

    const openingKey = `prices:opening:${dateKey}`;
    
    // Get opening prices from Redis, or store them if not present
    let openingPrices = await redis.get(openingKey);
    if (!openingPrices) {
      openingPrices = {
        gold24k: openPrices.gold24k,
        gold22k: openPrices.gold22k,
        silver: openPrices.silver,
        usdinr: openPrices.usdinr,
        crudeoil: openPrices.crudeoil,
        timestamp: Date.now()
      };
      await redis.set(openingKey, openingPrices, { ex: 86400 * 2 });
    }

    // 2. Identify assets with >2% fluctuation
    const assets = [
      { id: 'gold24k', name: 'Gold 24K (per 10g)', formatSymbol: '₹' },
      { id: 'gold22k', name: 'Gold 22K (per 10g)', formatSymbol: '₹' },
      { id: 'silver', name: 'Silver (per 1kg)', formatSymbol: '₹' },
      { id: 'usdinr', name: 'USD to INR Rate', formatSymbol: '₹' },
      { id: 'crudeoil', name: 'Crude Oil (WTI)', formatSymbol: '$' }
    ];

    const alertsToSend = [];

    for (const asset of assets) {
      const current = currentPrices[asset.id];
      const opening = openingPrices[asset.id] || openPrices[asset.id];
      
      if (!opening) continue;

      const pctChange = ((current - opening) / opening) * 100;

      if (Math.abs(pctChange) >= 2.0) {
        // Check if alert already sent today for this asset
        const sentKey = `prices:alert_sent:${dateKey}:${asset.id}`;
        const alreadySent = await redis.get(sentKey);

        if (!alreadySent) {
          alertsToSend.push({
            assetId: asset.id,
            assetName: asset.name,
            current,
            opening,
            change: pctChange,
            symbol: asset.formatSymbol,
            sentKey
          });
        }
      }
    }

    // 3. Broadcast alerts if there are any
    if (alertsToSend.length > 0) {
      // Get subscribers
      const subscribers = await redis.smembers('telegram_users');

      if (subscribers && subscribers.length > 0) {
        for (const alert of alertsToSend) {
          const arrow = alert.change > 0 ? '📈' : '📉';
          const sign = alert.change > 0 ? '+' : '';
          const alertMessage = `🚨 *Price Fluctuation Alert* 🚨

${arrow} *${alert.name}* has changed by *${sign}${alert.change.toFixed(2)}%* today!

🔹 *Current Price:* ${alert.symbol}${alert.current.toLocaleString('en-IN')}
🔹 *Opening Price:* ${alert.symbol}${alert.opening.toLocaleString('en-IN')}

_Track commodity movements live on our PWA!_ 🇮🇳`;

          // Send message to all users
          await Promise.all(
            subscribers.map(chatId => sendTelegramMessage(token, chatId, alertMessage))
          );

          // Mark as sent for today
          await redis.set(alert.sentKey, 'true', { ex: 86400 }); // Expire in 1 day
        }
      }
    }

    return res.status(200).json({
      status: 'success',
      checkedAssets: assets.length,
      alertsBroadcasted: alertsToSend.length
    });
  } catch (error) {
    console.error('Cron job error:', error);
    return res.status(500).json({ error: 'Alert pipeline execution failed', details: error.message });
  }
}
