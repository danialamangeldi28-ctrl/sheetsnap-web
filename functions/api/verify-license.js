// Cloudflare Pages Function: Stateless Gumroad License Verification Proxy for SheetSnap
const PRODUCT_ID = 'cRvU_2M746zFtiHLBkz8gA==';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => null);
    const rawKey = body && typeof body.license_key === 'string' ? body.license_key.trim() : '';

    if (!rawKey || rawKey.length < 8 || rawKey.length > 128) {
      return new Response(
        JSON.stringify({ valid: false, message: 'Please enter a valid Gumroad license key.' }),
        { status: 400, headers: corsHeaders() }
      );
    }

    const productId = (context.env && context.env.SHEETSNAP_GUMROAD_PRODUCT_ID) || PRODUCT_ID;
    if (!productId || productId.startsWith('REPLACE_WITH_')) {
      return new Response(
        JSON.stringify({ valid: false, message: 'License server product ID is not configured yet.' }),
        { status: 503, headers: corsHeaders() }
      );
    }

    const form = new URLSearchParams();
    form.set('product_id', productId);
    form.set('license_key', rawKey);
    form.set('increment_uses_count', 'true');

    const gumroadResp = await fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });

    const data = await gumroadResp.json().catch(() => ({}));

    if (gumroadResp.ok && data && data.success) {
      const p = data.purchase || {};
      if (p.refunded || p.chargebacked || p.disputed) {
        return new Response(
          JSON.stringify({ valid: false, message: 'This license key was refunded or disputed.' }),
          { status: 403, headers: corsHeaders() }
        );
      }
      return new Response(
        JSON.stringify({ valid: true, uses: data.uses || 1, message: 'SheetSnap Pro Lifetime license verified.' }),
        { status: 200, headers: corsHeaders() }
      );
    }

    return new Response(
      JSON.stringify({
        valid: false,
        message: (data && data.message) || 'License key not found or invalid for SheetSnap Pro.'
      }),
      { status: 404, headers: corsHeaders() }
    );
  } catch (_) {
    return new Response(
      JSON.stringify({ valid: false, message: 'Temporary verification error. Please retry.' }),
      { status: 500, headers: corsHeaders() }
    );
  }
}
