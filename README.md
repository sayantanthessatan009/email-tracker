# Mail Tracker for Yahoo Mail Outreach

Tracks whether/when/how many times a supplier opens your email. Works with Yahoo
Mail (or any webmail) because it doesn't depend on Yahoo's API — it's a 1x1
tracking pixel embedded in the email HTML.

## What this CAN tell you
- Whether the email was opened at least once
- Roughly when it was first/last opened
- How many times the image reloaded (rough proxy for repeat opens/forwards)

## What this CANNOT tell you
- How long they read it (no JS runs inside email clients — no "time on page")
- Reliable opens if the recipient's client blocks remote images (common
  default in many corporate mail clients) — you'll get a false negative
- A single, instant "open" the moment you hit send if Yahoo/the recipient's
  provider pre-fetches images for spam scanning — this can register as a
  false-positive "open" before the human ever sees it

## Setup

1. **Supabase**: run `schema.sql` in your Supabase SQL editor (same project
   you already use for `psmc-rfq-command-centre` works fine — just a new
   couple of tables).

2. **Deploy to Vercel**:
   ```
   vercel deploy
   ```
   Set environment variables in Vercel project settings:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `TRACK_DOMAIN` = your deployed URL, e.g. `https://mailtrack-psmc.vercel.app`

3. **Generate a tracking pixel before sending**:
   ```bash
   curl -X POST https://mailtrack-psmc.vercel.app/api/create \
     -H "Content-Type: application/json" \
     -d '{"recipient": "supplier@example.com", "subject": "Enquiry - W2D250-GA04-15"}'
   ```
   Response:
   ```json
   {
     "tracking_id": "...",
     "pixel_html": "<img src=\"https://mailtrack-psmc.vercel.app/api/track?id=...\" width=\"1\" height=\"1\" style=\"display:none\" alt=\"\" />"
   }
   ```

4. **Insert into Yahoo Mail**:
   Yahoo's compose window strips raw HTML if you paste it as text, so the
   reliable way is:
   - Compose your email normally in Yahoo Mail
   - Add any 1x1 or small image at the end of the body (Yahoo's image insert
     tool, "Insert > Photo", using a transparent PNG hosted at your pixel URL)
   - OR use a browser extension that lets you inject raw HTML into the Yahoo
     compose iframe (e.g. a simple userscript with Tampermonkey) — happy to
     write that script too if you want a one-click "insert tracking pixel"
     button inside Yahoo's compose window

5. **View results**: open `dashboard.html` locally or host it, punch in your
   Supabase URL + anon key, click Load.

## Note on consent
Open tracking on business correspondence (like supplier RFQ follow-ups) is
common practice (most CRM/sales tools like Mailtrack, Yesware, HubSpot do
exactly this). It's still good practice to keep it to professional
correspondence rather than personal mail, since it does track a third party
without their explicit knowledge.
