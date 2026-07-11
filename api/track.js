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

  const { id } = req.query;
  
  if (!id) {
    return res.status(200).send(PIXEL);
  }

  const rawIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || 
                req.socket?.remoteAddress || "unknown";
  const ipHash = hashIp(rawIp);
  const userAgent = req.headers["user-agent"] || "unknown";

  try {
    // Log the open event
    await supabase.from("email_open_events").insert({
      tracking_id: id,
      ip_hash: ipHash,
      user_agent: userAgent
    });

    // ATOMIC increment (no race condition)
    await supabase.rpc('increment_open_count', { track_id: id });

  } catch (err) {
    console.error(err);
  }

  res.status(200).send(PIXEL);
}