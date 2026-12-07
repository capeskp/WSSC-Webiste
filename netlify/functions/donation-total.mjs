// Running total for the donations appeal.
// Reads completed Stripe Checkout sessions for ONE payment link and adds them up.
// Needs two Netlify environment variables (never put these in the website code):
//   STRIPE_DONATIONS_KEY  - a Stripe *restricted* key with "Checkout Sessions: Read" only
//   STRIPE_PAYMENT_LINK_ID - the payment link's id, e.g. plink_123...
// Returns only totals: no names, emails or amounts per donor.
export default async () => {
  const key = process.env.STRIPE_DONATIONS_KEY;
  const link = process.env.STRIPE_PAYMENT_LINK_ID;
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=60",
    "Netlify-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
  };
  if (!key || !link) {
    return new Response(JSON.stringify({ configured: false }), { status: 200, headers });
  }
  let total = 0, count = 0, currency = "gbp", after = null;
  try {
    for (let page = 0; page < 50; page++) {
      const q = new URLSearchParams({ payment_link: link, status: "complete", limit: "100" });
      if (after) q.set("starting_after", after);
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions?" + q, {
        headers: { Authorization: "Bearer " + key },
      });
      if (!r.ok) throw new Error("Stripe " + r.status);
      const data = await r.json();
      for (const s of data.data) {
        if (s.payment_status === "paid") {
          total += s.amount_total || 0;
          count += 1;
          currency = s.currency || currency;
        }
      }
      if (!data.has_more || !data.data.length) break;
      after = data.data[data.data.length - 1].id;
    }
  } catch (e) {
    return new Response(JSON.stringify({ configured: true, error: true }), {
      status: 200, headers: { ...headers, "Netlify-CDN-Cache-Control": "public, s-maxage=30" },
    });
  }
  return new Response(JSON.stringify({ configured: true, total: total / 100, count, currency }), { status: 200, headers });
};
