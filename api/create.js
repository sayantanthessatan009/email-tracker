import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const TRACK_DOMAIN = process.env.TRACK_DOMAIN;
const API_SECRET = process.env.API_SECRET;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Optional auth check
  if (API_SECRET && req.headers.authorization !== `Bearer ${API_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Config check
  if (!TRACK_DOMAIN) {
    console.error('TRACK_DOMAIN not configured');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const { recipient, subject } = req.body || {};

  // Validation
  if (!recipient || typeof recipient !== 'string') {
    return res.status(400).json({ error: 'Recipient email required' });
  }

  const cleanRecipient = recipient.toLowerCase().trim();
  
  if (!EMAIL_REGEX.test(cleanRecipient)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  const tracking_id = randomUUID();
  const cleanSubject = subject ? subject.trim().substring(0, 998) : null;

  try {
    const { error } = await supabase.from('email_tracking').insert({
      tracking_id,
      recipient: cleanRecipient,
      subject: cleanSubject,
      open_count: 0,
      created_at: new Date().toISOString()
    });

    if (error) throw error;

    const pixelUrl = `${TRACK_DOMAIN}/api/track?id=${tracking_id}`;
    const pixel_html = `<!-- tracking pixel --><img src="${pixelUrl}" width="1" height="1" alt="" style="display:block;border:0;outline:none;opacity:0;mso-hide:all;" />`;

    res.status(201).json({
      success: true,
      tracking_id,
      pixel_html,
      pixelUrl
    });
  } catch (err) {
    console.error('Create tracking error:', err);
    res.status(500).json({ error: 'Failed to create tracking record' });
  }
}