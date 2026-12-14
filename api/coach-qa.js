"use strict";
const { createClient } = require("@supabase/supabase-js");
const { createCoachPreview } = require("../src/server/coach-preview.cjs");
const { createCloudflareQa, model: exactModel } = require("../src/server/coach-cloudflare-qa.cjs");
const QA = "https://mopdpbaktzdjtfoameya.supabase.co";
const FIXTURE = "Fictional runner logged walks of 15 and 20 minutes. How many minutes were logged, and what is one easy next step?";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function buildCoachQaRoute({ env = process.env, clientFactory = createClient, request = fetch, clock = Date.now } = {}) {
  const key = env.PULSEPILOT_COACH_QA_PUBLISHABLE_KEY;
  const model = env.PULSEPILOT_COACH_MODEL;
  const fixtures = (env.PULSEPILOT_COACH_QA_FIXTURES || "").split(",");
  const account = env.PULSEPILOT_COACH_CF_ACCOUNT;
  const apiToken = env.PULSEPILOT_COACH_CF_TOKEN;
  const origin = `https://${env.VERCEL_URL || ""}`;
  function enabled() {
    const now = clock();
    const until = Date.parse(env.PULSEPILOT_COACH_QA_ALLOWANCE_UNTIL || "");
    return env.VERCEL_ENV === "preview" &&
      env.PULSEPILOT_COACH_PREVIEW_ENABLED === "true" && env.PULSEPILOT_COACH_MODEL_QA_ENABLED === "true" &&
      env.PULSEPILOT_COACH_QA_ALLOWANCE === "verified-no-additional-charge" && until > now && until <= now + 86_400_000 &&
      env.PULSEPILOT_COACH_QA_URL === QA && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin) &&
      /^sb_publishable_[A-Za-z0-9_-]+$/.test(key || "") && model === exactModel &&
      model === env.PULSEPILOT_COACH_QA_APPROVED_MODEL &&
      fixtures.length === 2 && new Set(fixtures).size === 2 && fixtures.every(id => uuid.test(id)) && /^[a-f0-9]{32}$/.test(account || "") && /^[A-Za-z0-9_-]{30,150}$/.test(apiToken || "");
  }
  const provider = createCloudflareQa({ env, request });
  return async function route(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const reject = (status, error) => res.status(status).json({ error });
    if (req.method !== "POST") { res.setHeader("Allow", "POST"); return reject(405, "method"); }
    if (!enabled()) return reject(503, "unavailable");
    if (req.headers?.origin !== origin || req.headers?.["sec-fetch-site"] === "cross-site") return reject(403, "origin");
    if (!/^application\/json(?:;|$)/i.test(req.headers?.["content-type"] || "")) return reject(415, "content_type");
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length !== 2 ||
        req.body.message !== FIXTURE || req.body.includeLogs !== false) return reject(400, "fixture_only");
    let caller, owner;
    return createCoachPreview({
      enabled: true,
      async authenticate(token) {
        const scoped = clientFactory(QA, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const { data, error } = await scoped.auth.getUser(token);
        if (error || !fixtures.includes(data?.user?.id)) return null;
        caller = scoped; owner = data.user.id;
        return { subject: owner, synthetic: true };
      },
      async checkConsent({ subject }) {
        if (!caller || subject !== owner) return null;
        const { data, error } = await caller.from("coach_consent").select("version,provider,logs").eq("user_id", owner).maybeSingle();
        return error ? null : data;
      },
      async allowQuota({ subject, requestId }) {
        if (!enabled() || !caller || subject !== owner) return false;
        const { error, data } = await caller.rpc("reserve_my_coach_qa_once", { p_request_id: requestId });
        return !error && data === true;
      },
      async loadForOwner() { throw new Error("Provider QA never reads account summaries"); },
      async generate(payload) {
        if (!enabled() || payload?.personal !== false || payload?.purpose !== "synthetic-preview-only") throw new Error("fixture only");
        return provider({ personal: false, purpose: "synthetic-preview-only", messages: [
          { role: "system", content: "Respond briefly with general exercise education only. No account claims or medical advice." },
          { role: "user", content: FIXTURE },
        ] });
      },
    })(req, res);
  };
}
module.exports = buildCoachQaRoute();
module.exports.buildCoachQaRoute = buildCoachQaRoute;
module.exports.FIXTURE = FIXTURE;
