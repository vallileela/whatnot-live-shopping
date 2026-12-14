import crypto from 'node:crypto';

function cleanEnv(val: string | undefined): string {
  return (val || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function isRazorpayConfigured(): boolean {
  return Boolean(cleanEnv(process.env.RAZORPAY_KEY_ID) && cleanEnv(process.env.RAZORPAY_KEY_SECRET));
}

export function getRazorpayPublicKeyId(): string | null {
  return cleanEnv(process.env.RAZORPAY_KEY_ID) || null;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  currency?: string;
}): Promise<{ id: string; amount: number; currency: string; keyId: string }> {
  const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.');
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: params.currency || 'INR',
      receipt: params.receipt.slice(0, 40),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    amount?: number;
    currency?: string;
    error?: { description?: string };
  };
  if (!res.ok || !data.id) {
    throw new Error(data.error?.description || `Razorpay order creation failed (${res.status})`);
  }

  return {
    id: data.id,
    amount: Number(data.amount ?? params.amountPaise),
    currency: String(data.currency ?? (params.currency || 'INR')),
    keyId,
  };
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
  if (!keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(params.signature.trim(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
