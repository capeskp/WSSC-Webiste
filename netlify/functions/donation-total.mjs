// Running totals for the donations appeal.
// Adds up completed Stripe Checkout sessions for each of the appeal's payment links.
// Netlify environment variables (never put these in the website code):
//   STRIPE_DONATIONS_KEY    - a Stripe *restricted* key with "Checkout Sessions: Read" only
//   STRIPE_PAYMENT_LINK_IDS - the payment link ids, comma separated, e.g. plink_aaa,plink_bbb
// Returns only totals: no names, emails or individual amounts.
const pence = (n) => Math.round(n) / 100;
export default async () => {
  const key = process.env.STRIPE_DONATIONS_KEY;
  const ids = (process.env.STRIPE_PAYMENT_LINK_IDS || process.env.STRIPE_PAYMENT_LINK_ID || "")
    .split(",").map((s) => s.trim()).filter((s) => /^plink_[A-Za-z0-9]+$/.test(s));
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=60",
    "Netlify-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
  };
  if (!key || !ids.length) {
    return new Response(JSON.stringify({ configured: false }), { status: 200, headers });
  }
  const links = {};
  let total = 0, count = 0;
  try {
    for (const id of ids) {
      let t = 0, c = 0, after = null;
      for (let page = 0; page < 50; page++) {
        const q = new URLSearchParams({ payment_link: id, status: "complete", limit: "100" });
        if (after) q.set("starting_after", after);
        const r = await fetch("https://api.stripe.com/v1/checkout/sessions?" + q, {
          headers: { Authorization: "Bearer " + key },
        });
        if (!r.ok) throw new Error("Stripe " + r.status);
        const data = await r.json();
        for (const s of data.data) {
          if (s.payment_status === "paid") { t += s.amount_total || 0; c += 1; }
        }
        if (!data.has_more || !data.data.length) break;
        after = data.data[data.data.length - 1].id;
      }
      links[id] = { total: pence(t), count: c };
      total += t; count += c;
    }
  } catch (e) {
    return new Response(JSON.stringify({ configured: true, error: true }), {
      status: 200, headers: { ...headers, "Netlify-CDN-Cache-Control": "public, s-maxage=30" },
    });
  }
  return new Response(JSON.stringify({ configured: true, total: pence(total), count, links }), { status: 200, headers });
};
