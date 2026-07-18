import { Redis } from '@upstash/redis'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL || '',
  token: process.env.UPSTASH_REDIS_REST_TOKEN || '',
})

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(450).json({ error: 'Method not allowed' });
  }

  const { name, email, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Missing required fields: name, email, and message are all required.' });
  }

  try {
    const feedbackItem = {
      name,
      email,
      message,
      timestamp: Date.now(),
      ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress
    };

    // Store in Upstash Redis list named 'feedback'
    await redis.lpush('feedback', JSON.stringify(feedbackItem));

    return res.status(200).json({ success: true, message: 'Thank you for your feedback!' });
  } catch (error) {
    console.error('Feedback submission error:', error);
    return res.status(500).json({ error: 'Failed to save feedback', details: error.message });
  }
}
