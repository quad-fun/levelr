import type Stripe from 'stripe';
export function isProjectPurchase(body: unknown): body is { plan: 'project' } {
  return !!body && typeof body === 'object' && !Array.isArray(body) && 'plan' in body && body.plan === 'project' && Object.keys(body).every(key => key === 'plan');
}
export function projectCheckoutParameters({ userId, customerId, priceId, origin, automaticTax }: { userId: string; customerId: string; priceId: string; origin: string; automaticTax: boolean }): Stripe.Checkout.SessionCreateParams {
  return {
    customer: customerId, client_reference_id: userId, line_items: [{ price: priceId, quantity: 1 }], mode: 'payment',
    success_url: `${origin}/analyze?checkout=success`, cancel_url: `${origin}/pricing?checkout=cancelled`,
    billing_address_collection: 'required', tax_id_collection: { enabled: true },
    customer_update: { address: 'auto', name: 'auto' }, automatic_tax: { enabled: automaticTax },
    metadata: { clerk_user_id: userId, price_id: priceId, app: 'levelr', plan: 'project' },
    payment_intent_data: { metadata: { clerk_user_id: userId, app: 'levelr', plan: 'project' } },
    invoice_creation: { enabled: true },
  };
}
