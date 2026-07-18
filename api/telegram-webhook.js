import { Redis } from '@upstash/redis'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL || '',
  token: process.env.UPSTASH_REDIS_REST_TOKEN || '',
})

async function sendTelegramMessage(token, chatId, text) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown'
    })
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Telegram API returned error: ${response.status} ${errorText}`);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(450).end('Method Not Allowed');
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('TELEGRAM_BOT_TOKEN environment variable is not defined.');
    return res.status(200).json({ error: 'TELEGRAM_BOT_TOKEN not configured.' });
  }

  try {
    const update = req.body;
    if (!update || !update.message) {
      // Return 200 to prevent Telegram from retrying endlessly
      return res.status(200).json({ status: 'ok', detail: 'No message in update' });
    }

    const message = update.message;
    const chatId = message.chat?.id;
    const text = message.text || '';
    const firstName = message.from?.first_name || 'there';

    if (chatId && text.trim().toLowerCase().startsWith('/start')) {
      // 1. Add chat_id to Upstash Redis set 'telegram_users'
      await redis.sadd('telegram_users', chatId.toString());

      // 2. Send welcome message back
      const welcomeMessage = `Hello *${firstName}*! 👋

Welcome to the *Indian Commodity & Currency Price Tracker Bot*! 🇮🇳

You have been successfully registered. You will now receive automatic notifications directly in this chat when any of the following prices fluctuate by *more than 2%* compared to the day's opening price:
✨ *Gold 24K* (per 10g)
✨ *Gold 22K* (per 10g)
✨ *Silver* (per 1kg)
✨ *USD to INR Exchange Rate*
✨ *WTI Crude Oil* (per barrel)

To stop receiving alerts, you can unsubscribe at any time (this bot will process further features soon). Enjoy tracking!`;

      await sendTelegramMessage(token, chatId, welcomeMessage);
    }

    return res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('Telegram Webhook error:', error);
    // Always return 200 to Telegram to prevent retry loops
    return res.status(200).json({ status: 'error', detail: error.message });
  }
}
