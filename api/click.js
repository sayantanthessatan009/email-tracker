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
    // Only insert if record doesn't exist (for Tampermonkey fallback IDs)
    // This won't overwrite existing recipient/subject data
    await supabase.from('email_tracking').upsert({
      tracking_id: id,
      recipient: 'unknown',
      subject: null,
      open_count: 0
    }, { 
      onConflict: 'tracking_id',
      ignoreDuplicates: true  // <-- THIS IS THE FIX
    });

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

  res.status(200).send(PIXEL);
}