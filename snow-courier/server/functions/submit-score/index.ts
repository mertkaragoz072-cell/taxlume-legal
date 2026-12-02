// Supabase Edge Function: POST /functions/v1/submit-score
// Re-plays the submitted run with the game's own simulation and stores the score only if it holds up.
// Deploy:  supabase functions deploy submit-score
// The verifier bundle is generated from src/core by `npm run server:build` (see ../../README.md).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { dailySeed, sanitizeLog, verifyReplay } from '../_shared/verify.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (status: number, body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const dayOf = (d: Date): string => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  let p: any;
  try {
    const text = await req.text();
    if (text.length > 400_000) return reply(413, { error: 'too large' });
    p = JSON.parse(text);
  } catch {
    return reply(400, { error: 'bad json' });
  }
  const { player, name, mode, day, score } = p ?? {};
  // Only a clean, size-capped log survives: it is what gets replayed AND what gets stored.
  const log = sanitizeLog(p?.log);
  if (typeof player !== 'string' || player.length < 8 || player.length > 64) return reply(400, { error: 'player' });
  if (typeof name !== 'string' || name.length < 1 || name.length > 14) return reply(400, { error: 'name' });
  if (mode !== 'daily' && mode !== 'endless') return reply(400, { error: 'mode' });
  if (!Number.isInteger(score) || score < 0 || score > 5_000_000) return reply(400, { error: 'score' });
  if (!log) return reply(400, { error: 'log (malformed, too long, or made by an outdated version of the game)' });

  if (mode === 'daily') {
    // The daily challenge: the road is fixed by the day, nothing may be bought, and the day must be today-ish
    // (players in any time zone: yesterday, today or tomorrow in UTC).
    const now = Date.now();
    const days = [-1, 0, 1].map((o) => dayOf(new Date(now + o * 86_400_000)));
    if (!days.includes(day)) return reply(400, { error: 'day' });
    if (log.seed !== dailySeed(day)) return reply(400, { error: 'seed' });
    if (log.companion || Object.values(log.upgrades).some((v) => v)) return reply(400, { error: 'upgrades not allowed' });
  } else if (day !== 'all') {
    return reply(400, { error: 'day' });
  }

  const check = verifyReplay(log, score);
  if (!check.ok) return reply(422, { error: 'score does not match the replay', replayed: check.replayed });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: old } = await db.from('scores').select('score').eq('mode', mode).eq('day', day).eq('player', player).maybeSingle();
  if (!old || old.score < check.replayed) {
    const { error } = await db.from('scores').upsert({ mode, day, player, name, score: check.replayed, distance: check.distance, log }, { onConflict: 'mode,day,player' });
    if (error) return reply(500, { error: error.message });
  }
  const { count } = await db.from('scores').select('*', { count: 'exact', head: true }).eq('mode', mode).eq('day', day).gt('score', Math.max(old?.score ?? 0, check.replayed));
  return reply(200, { ok: true, rank: (count ?? 0) + 1 });
});
