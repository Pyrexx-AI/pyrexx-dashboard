import DodoPayments from "dodopayments";

function getClient() {
  const apiKey = process.env.DODO_API_KEY;
  if (!apiKey) {
    throw new Error("Missing DODO_API_KEY environment variable.");
  }

  const isLive = process.env.DODO_ENVIRONMENT === "live_mode";

  if (isLive && apiKey.startsWith("test_")) {
    console.warn("⚠️ Warning: DODO_ENVIRONMENT is 'live_mode' but DODO_API_KEY starts with 'test_'.");
  }

  return new DodoPayments({
    bearerToken: apiKey,
    environment: isLive ? "live_mode" : "test_mode",
  });
}

export interface CreateCheckoutParams {
  clinicId: string;
  clinicName: string;
  contactEmail: string;
  /** Recurring Dodo subscription product ID for the selected plan tier. */
  productId: string;
  /** Optional one-time $1,000 setup fee product ID bundled in the same checkout cart. */
  setupProductId?: string;
  includeSetupFee?: boolean;
  returnUrl: string;
}

export interface DodoCheckoutSession {
  sessionId: string;
  checkoutUrl: string;
}

/**
 * Creates a Dodo Payments checkout session combining the one-time $1,000
 * setup fee product and the monthly recurring plan product in `product_cart`.
 */
export async function createCheckoutSession(
  params: CreateCheckoutParams
): Promise<DodoCheckoutSession> {
  const client = getClient();

  const cart: Array<{ product_id: string; quantity: number }> = [
    { product_id: params.productId, quantity: 1 },
  ];

  if (params.includeSetupFee && params.setupProductId) {
    cart.unshift({ product_id: params.setupProductId, quantity: 1 });
  }

  const session = await client.checkoutSessions.create({
    product_cart: cart,
    customer: {
      email: params.contactEmail,
      name: params.clinicName,
    },
    metadata: {
      clinic_id: params.clinicId,
      includes_setup_fee: params.includeSetupFee && params.setupProductId ? "true" : "false",
    },
    return_url: params.returnUrl,
  });

  if (!session.checkout_url) {
    throw new Error("Dodo checkout session created but no checkout_url was returned");
  }

  return {
    sessionId: session.session_id,
    checkoutUrl: session.checkout_url,
  };
}

export async function createBillingPortalSession(
  dodoCustomerId: string,
  returnUrl: string
): Promise<{ portalUrl: string }> {
  const client = getClient();
  const portal = await client.customers.customerPortal.create(dodoCustomerId, {
    return_url: returnUrl,
  });
  return { portalUrl: portal.link };
}