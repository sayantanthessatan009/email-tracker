import { createClient } from '@supabase/supabase-js';
import { createHash } from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const PIXEL = Buffer.from("R0lGODlhAQABAIABAP///wAAACwAAAAAAQABAAACAkQBADs=", "base64");

function hashIp(ip) {
  return createHash('sha256').update(ip).digest('hex').substring(0, 16);
}

export default async function handler(req, res) {
  // Set headers immediately for CORS and cache control
  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).send(PIXEL);
  }

  const { id } = req.query;
  
  if (!id) {
    return res.status(200).send(PIXEL);
  }

  const rawIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || 
                req.socket?.remoteAddress || "unknown";
  const ipHash = hashIp(rawIp);
  const userAgent = req.headers["user-agent"] || "unknown";

  try {
    // Ensure tracking record exists (handles Tampermonkey fallback IDs)
    await supabase.from('email_tracking').upsert({
      tracking_id: id,
      recipient: 'unknown',
      subject: null,
      open_count: 0
    }, { onConflict: 'tracking_id' });

    // Log the open event
    await supabase.from("email_open_events").insert({
      tracking_id: id,
      event_type: 'open',
      ip_hash: ipHash,
      user_agent: userAgent
    });

    // Atomic increment
    await supabase.rpc('increment_open_count', { track_id: id });
    
  } catch (err) {
    console.error('Tracking error:', err);
  }

  // Always return pixel
  res.status(200).send(PIXEL);
}