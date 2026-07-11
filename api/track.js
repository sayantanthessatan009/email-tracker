import { createClient } from '@supabase/supabase-js';
import { createHash } from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const PIXEL = Buffer.from("R0lGODlhAQABAIABAP///wAAACwAAAAAAQABAAACAkQBADs=", "base64");

function hashIp(ip) {
  return createHash('sha256').update(ip).digest('hex');
}

// Simple rate limiting (use Redis in production for multi-instance)
const rateLimit = new Map();
const RATE_WINDOW = 60000; // 1 minute
const MAX_OPENS = 10;

function checkRateLimit(ipHash, id) {
  const key = `${ipHash}:${id}`;
  const now = Date.now();
  const attempts = rateLimit.get(key) || [];
  
  // Clean old attempts
  const recent = attempts.filter(t => now - t < RATE_WINDOW);
  
  if (recent.length >= MAX_OPENS) return false;
  
  recent.push(now);
  rateLimit.set(key, recent);
  
  // Cleanup old entries every 100 requests
  if (Math.random() < 0.01) cleanupRateLimit();
  
  return true;
}

function cleanupRateLimit() {
  const now = Date.now();
  for (const [key, attempts] of rateLimit.entries()) {
    const recent = attempts.filter(t => now - t < RATE_WINDOW);
    if (recent.length === 0) rateLimit.delete(key);
    else rateLimit.set(key, recent);
  }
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
  
  // Validate UUID format
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return res.status(200).send(PIXEL);
  }

  const rawIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || 
                req.socket?.remoteAddress || "unknown";
  const ipHash = hashIp(rawIp);
  const userAgent = req.headers["user-agent"] || "unknown";

  // Rate limit check
  if (!checkRateLimit(ipHash, id)) {
    return res.status(200).send(PIXEL);
  }

  try {
    // Only insert if record doesn't exist (preserves recipient/subject from create.js)
    await supabase.from('email_tracking').upsert({
      tracking_id: id,
      recipient: 'unknown',
      subject: null,
      open_count: 0,
      created_at: new Date().toISOString()
    }, { 
      onConflict: 'tracking_id',
      ignoreDuplicates: true  // CRITICAL: Prevents overwriting existing data
    });

    // Log the open event
    await supabase.from("email_open_events").insert({
      tracking_id: id,
      event_type: 'open',
      ip_hash: ipHash,
      user_agent: userAgent,
      opened_at: new Date().toISOString()
    });

    // Atomic increment
    await supabase.rpc('increment_open_count', { track_id: id });
    
  } catch (err) {
    console.error('Tracking error:', err);
  }

  res.status(200).send(PIXEL);
}