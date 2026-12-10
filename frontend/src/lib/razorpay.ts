/** Loads Razorpay Checkout (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/) and opens it. */

export type Checkout = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  planName: string;
  businessName: string;
  customerName: string | null;
  customerEmail: string | null;
};

export type CheckoutSuccess = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

type RazorpayInstance = { open: () => void; on: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading = null;
        reject(new Error('Couldn’t load the payment window. Check your connection and try again.'));
      };
      document.body.appendChild(s);
    });
  }
  return loading;
}

/**
 * Resolves with Razorpay's signed result, or null if the customer closed the window without trying to pay.
 * A failed attempt keeps the window open for a retry; closing it after a failure rejects with the reason.
 */
export async function payWithRazorpay(c: Checkout): Promise<CheckoutSuccess | null> {
  await loadScript();
  return new Promise((resolve, reject) => {
    let failure: string | null = null;
    const rzp = new window.Razorpay!({
      key: c.keyId,
      order_id: c.orderId,
      amount: c.amountPaise,
      currency: c.currency,
      name: 'ChatSaathi',
      description: `${c.planName} plan · 1 month · ${c.businessName}`,
      prefill: { name: c.customerName ?? undefined, email: c.customerEmail ?? undefined },
      theme: { color: '#0e7c5d' },
      handler: (resp: CheckoutSuccess) => resolve(resp),
      modal: { ondismiss: () => (failure ? reject(new Error(failure)) : resolve(null)) },
    });
    rzp.on('payment.failed', (resp) => { failure = resp.error?.description || 'Payment failed. No money was taken.'; });
    rzp.open();
  });
}
