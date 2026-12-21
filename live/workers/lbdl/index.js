/**
 * lbdl — the short links of labodeludo.dev, served from lbdl.dev.
 *
 * LinkedIn rewrites to lnkd.in any link of 26 characters or more, counted as
 * typed (tested 2026-10-24). `labodeludo.dev/` takes 15 of the 25 and left the
 * code 10; `lbdl.dev/` takes 9 and leaves it 16, enough for most article slugs
 * as they are.
 *
 * The list is NOT kept here. The site already publishes it at
 * labodeludo.dev/liens-courts.json (built from each article's and cast's
 * `court` field), so this Worker reads that file and answers with one 301 to
 * the page. A new code goes live with the site's prod deploy, with no apply
 * in this repo.
 *
 * Plain single-file ESM, no build step, for the same reason as bob-chat:
 * content_sha256 has to be computable at PLAN time from a bare checkout.
 */

const SITE = "https://labodeludo.dev";
const LIST_URL = `${SITE}/liens-courts.json`;
// A new code shows up within this long after the prod deploy. Short on
// purpose: a post goes out minutes after its article.
const LIST_TTL_S = 300;
const TIMEOUT_MS = 3_000;

async function loadLinks() {
  const res = await fetch(LIST_URL, {
    cf: { cacheTtl: LIST_TTL_S, cacheEverything: true },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`liens-courts.json: HTTP ${res.status}`);
  const { links } = await res.json();
  return new Map(links.map((l) => [l.code, l.target]));
}

function redirect(location) {
  return new Response(null, {
    status: 301,
    headers: { Location: location, "Cache-Control": `public, max-age=${LIST_TTL_S}` },
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    // "/vmotion", "/vmotion/" and "/cast/nvme" all name a code; LinkedIn and
    // mail clients append their own query string, which follows the visitor.
    const code = url.pathname.replace(/^\/+|\/+$/g, "");
    if (!code) return redirect(`${SITE}/`);

    let links;
    try {
      links = await loadLinks();
    } catch {
      // The list is unreachable. labodeludo.dev serves no short link of its
      // own, so the best left is the home page, and a 302: a 301 would let
      // browsers keep this answer after the list is back.
      return new Response(null, { status: 302, headers: { Location: `${SITE}/` } });
    }

    const target = links.get(code);
    if (target) return redirect(`${SITE}${target}${url.search}`);

    return new Response(
      `<!doctype html><meta charset="utf-8"><title>Lien inconnu</title>` +
        `<p>Ce lien court n'existe pas. <a href="${SITE}/">labodeludo.dev</a></p>`,
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  },
};
