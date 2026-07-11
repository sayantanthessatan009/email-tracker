import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const TRACK_DOMAIN = process.env.TRACK_DOMAIN;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST only' });
  }

  const { recipient, subject } = req.body || {};
  if (!recipient || !recipient.includes('@')) {
    return res.status(400).json({ error: 'Valid recipient required' });
  }

  const tracking_id = randomUUID();

  try {
    const { error } = await supabase.from('email_tracking').insert({
      tracking_id,
      recipient: recipient.toLowerCase().trim(),
      subject: subject || null
    });

    if (error) throw error;

    const pixelUrl = `${TRACK_DOMAIN}/api/track?id=${tracking_id}`;
    const pixel_html = `<img src="${pixelUrl}" width="1" height="1" alt="" style="border:0;outline:none;opacity:0;" />`;

    res.status(200).json({ tracking_id, pixel_html, pixelUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}