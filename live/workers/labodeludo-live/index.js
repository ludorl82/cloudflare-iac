/**
 * labodeludo-live — the files the lab drops next to labodeludo.dev on its
 * own schedules, served from R2.
 *
 *   /banc/resultats.json      the model bench's public results (k3s-iac,
 *                             banc-modeles/veille.py)
 *   /banc/voix.json           the speech bench's public results (k3s-iac,
 *                             banc-modeles/veille_voix.py)
 *   /console/instantane.json  the console snapshot (nixos-iac,
 *                             scripts/console-snapshot.sh)
 *
 * Neither is in the site's repository: each is written on its own schedule,
 * straight to where the site is served from. That worked while production was
 * an S3 bucket. Cloudflare Pages publishes a whole snapshot per deploy and has
 * no "drop one file beside it", so the files live in an R2 bucket and this
 * Worker answers their paths. The public addresses do not change.
 *
 * WHEN THE OBJECT IS NOT IN R2, the request goes on to the origin untouched.
 * That is what makes the move safe to do in steps: the routes can exist before
 * the writers switch to R2 (the origin, S3 today, still answers), and a file
 * that was never written stays the origin's 404 instead of becoming ours.
 *
 * Plain single-file ESM, no build step, for the same reason as bob-chat:
 * content_sha256 has to be computable at PLAN time from a bare checkout.
 */

// Path served -> key in the bucket. An exact list: nothing else in the bucket
// is reachable through this Worker.
export const KEYS = {
  "/banc/resultats.json": "banc/resultats.json",
  "/banc/voix.json": "banc/voix.json",
  "/console/instantane.json": "console/instantane.json",
};

// Same lifetime S3 served these with. Both files change at most once a day.
const MAX_AGE_S = 300;

export default {
  async fetch(request, env) {
    const key = KEYS[new URL(request.url).pathname];
    if (!key || (request.method !== "GET" && request.method !== "HEAD")) {
      return fetch(request);
    }

    let object;
    try {
      // onlyIf: with If-None-Match or If-Modified-Since satisfied, R2 returns
      // the object's metadata without a body, which becomes a 304 below.
      object = await env.LIVE.get(key, { onlyIf: request.headers });
    } catch {
      // R2 unreachable: the origin may still have the file.
      return fetch(request);
    }
    if (!object) return fetch(request);

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${MAX_AGE_S}`,
      ETag: object.httpEtag,
      "Last-Modified": object.uploaded.toUTCString(),
    });

    if (!("body" in object) || !object.body) {
      return new Response(null, { status: 304, headers });
    }
    headers.set("Content-Length", String(object.size));
    return new Response(request.method === "HEAD" ? null : object.body, { headers });
  },
};
