import Stripe from 'stripe';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey) {
    return res.status(500).json({ error: 'Server misconfigured: missing STRIPE_SECRET_KEY.' });
  }

  const { sessionId } = req.query;
  if (!sessionId || typeof sessionId !== 'string') {
    return res.status(400).json({ error: 'Missing sessionId' });
  }

  try {
    const stripe = new Stripe(stripeSecretKey);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== 'paid') {
      return res.status(200).json({ paid: false });
    }

    return res.status(200).json({
      paid: true,
      sessionId: session.id,
      courseId: session.metadata?.courseId || null,
      sectionId: session.metadata?.sectionId || null,
      type: session.metadata?.type || null,
      userId: session.metadata?.userId || null,
      classId: session.metadata?.classId || null,
      className: session.metadata?.className || null,
      earlyBirdApplied: session.metadata?.earlyBirdApplied === 'true',
      earlyBirdDiscount: Number(session.metadata?.earlyBirdDiscount || 0),
      dealApplied: session.metadata?.dealApplied === 'true',
      dealTitle: session.metadata?.dealTitle || '',
      dealDiscount: Number(session.metadata?.dealDiscount || 0),
      amount: typeof session.amount_total === 'number' ? session.amount_total / 100 : 0,
    });
  } catch (err) {
    console.error('Error verifying checkout session:', err);
    return res.status(500).json({ error: 'Failed to verify checkout session' });
  }
}
