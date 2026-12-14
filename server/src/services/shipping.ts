function cleanEnv(val: string | undefined): string {
  return (val || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function isShiprocketConfigured(): boolean {
  return Boolean(cleanEnv(process.env.SHIPROCKET_EMAIL) && cleanEnv(process.env.SHIPROCKET_PASSWORD));
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getShiprocketToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token;
  }
  const email = cleanEnv(process.env.SHIPROCKET_EMAIL);
  const password = cleanEnv(process.env.SHIPROCKET_PASSWORD);
  if (!email || !password) {
    throw new Error('Shiprocket credentials (SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD) are not configured.');
  }

  const res = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; message?: string };
  if (!res.ok || !data.token) {
    throw new Error(data.message || `Shiprocket auth failed (${res.status})`);
  }

  cachedToken = { token: data.token, expiresAt: Date.now() + 8 * 24 * 60 * 60 * 1000 };
  return data.token;
}

export async function createShiprocketShipment(params: {
  orderId: string;
  orderDateIso: string;
  buyerName: string;
  shippingAddress: string;
  itemName: string;
  subTotalInr: number;
}): Promise<{ shipmentId: string; trackingNumber: string; carrierName: string; labelUrl: string | null }> {
  const token = await getShiprocketToken();
  const [namePart, streetPart, cityPart] = params.shippingAddress.split(',').map((s) => s.trim());

  const createRes = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      order_id: params.orderId,
      order_date: params.orderDateIso.slice(0, 10),
      pickup_location: cleanEnv(process.env.SHIPROCKET_PICKUP_LOCATION) || 'Primary',
      billing_customer_name: namePart || params.buyerName,
      billing_last_name: '',
      billing_address: streetPart || params.shippingAddress || 'Customer Address',
      billing_city: cityPart || 'Mumbai',
      billing_pincode: '400001',
      billing_state: 'Maharashtra',
      billing_country: 'India',
      billing_email: cleanEnv(process.env.SHIPROCKET_BILLING_EMAIL) || 'orders@shopon.live',
      billing_phone: '9999999999',
      shipping_is_billing: true,
      order_items: [
        {
          name: params.itemName,
          sku: params.orderId.slice(0, 12),
          units: 1,
          selling_price: Math.max(1, Math.round(params.subTotalInr)),
        },
      ],
      payment_method: 'Prepaid',
      sub_total: Math.max(1, Math.round(params.subTotalInr)),
      length: 20,
      breadth: 15,
      height: 10,
      weight: 0.5,
    }),
  });

  const orderData = (await createRes.json().catch(() => ({}))) as {
    shipment_id?: number;
    awb_code?: string;
    courier_name?: string;
    message?: string;
  };
  if (!createRes.ok || !orderData.shipment_id) {
    throw new Error(orderData.message || `Shiprocket order creation failed (${createRes.status})`);
  }

  return {
    shipmentId: String(orderData.shipment_id),
    trackingNumber: String(orderData.awb_code || `SR-${orderData.shipment_id}`),
    carrierName: String(orderData.courier_name || 'Shiprocket Courier'),
    labelUrl: null,
  };
}

export async function fetchShiprocketTracking(awb: string): Promise<unknown> {
  const token = await getShiprocketToken();
  const res = await fetch(`https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(awb)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json().catch(() => ({}));
}
