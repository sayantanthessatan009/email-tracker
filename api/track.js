import { createClient } from '@supabase/supabase-js';
import { createHash } from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const PIXEL = Buffer.from(
  "R0lGODlhAQABAIABAP///wAAACwAAAAAAQABAAACAkQBADs=",
  "base64"
);

// Simple rate limiting (per instance - use Redis in production)
const rateLimit = new Map();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const MAX_REQUESTS = 10;

function isRateLimited(ip) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW;
  
  if (!rateLimit.has(ip)) {
    rateLimit.set(ip, [now]);
    return false;
  }
  
  const timestamps = rateLimit.get(ip).filter(t => t > windowStart);
  timestamps.push(now);
  rateLimit.set(ip, timestamps);
  
  return timestamps.length > MAX_REQUESTS;
}

function hashIp(ip) {
  // Hash IP for privacy/GDPR compliance
  return createHash('sha256').update(ip).digest('hex').substring(0, 16);
}

function isValidUUID(str) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
}

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  const { id } = req.query;

  if (!id || !isValidUUID(id)) {
    return pixelResponse(res); // Return pixel anyway to avoid leaking info
  }

  // Get real IP
  const rawIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || 
                req.socket?.remoteAddress || 
                "unknown";
  
  // Rate limit check
  if (isRateLimited(rawIp)) {
    return pixelResponse(res);
  }

  const ipHash = hashIp(rawIp);
  const userAgent = req.headers["user-agent"] || "unknown";

  try {
    // Log event (fire and forget)
    supabase.from("email_open_events").insert({
      tracking_id: id,
      ip_hash: ipHash,
      user_agent: userAgent
    }).then(({ error }) => {
      if (error) console.error('Event log error:', error);
    });

    // Atomic increment using RPC (avoids race condition)
    const { error: rpcError } = await supabase.rpc('increment_open_count', {
      track_id: id
    });

    // Fallback if RPC doesn't exist yet
    if (rpcError) {
      console.log('RPC failed, using fallback:', rpcError);
      
      const { data } = await supabase
        .from("email_tracking")
        .select("open_count, first_opened_at")
        .eq("tracking_id", id)
        .single();

      await supabase
        .from("email_tracking")
        .update({
          open_count: (data?.open_count || 0) + 1,
          first_opened_at: data?.first_opened_at || new Date().toISOString(),
          last_opened_at: new Date().toISOString()
        })
        .eq("tracking_id", id);
    }

  } catch (err) {
    console.error('Tracking error:', err);
  }

  return pixelResponse(res);
}

function pixelResponse(res) {
  res.setHeader("Content-Type", "image/gif");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.status(200).send(PIXEL);
}