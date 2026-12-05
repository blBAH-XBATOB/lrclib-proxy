export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  const incomingUrl = new URL(request.url);
  const proxyOrigin = incomingUrl.origin;

  const targetUrl = new URL(request.url);
  targetUrl.hostname = 'lrclib.net';
  targetUrl.protocol = 'https:';
  targetUrl.port = '';
  targetUrl.searchParams.delete('path');

  // Build clean headers instead of forwarding Vercel's internal headers
  const headers = new Headers();
  headers.set('Host', 'lrclib.net');
  headers.set('User-Agent', 'LRCLIB-Proxy/1.0 (https://github.com)');
  headers.set('Accept', request.headers.get('Accept') || '*/*');
  headers.set('Accept-Language', request.headers.get('Accept-Language') || 'en-US,en;q=0.9');

  if (request.headers.has('Content-Type')) {
    headers.set('Content-Type', request.headers.get('Content-Type'));
  }

  try {
    const response = await fetch(targetUrl.toString(), {
      method: request.method,
      headers,
      body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
      redirect: 'follow',
      signal: AbortSignal.timeout(10000), // Fail fast after 10s instead of hanging
    });

    const contentType = response.headers.get('content-type') || '';
    const newHeaders = new Headers(response.headers);
    newHeaders.set('Access-Control-Allow-Origin', '*');
    newHeaders.delete('Content-Length');
    newHeaders.delete('Content-Encoding');

    // Cache static JS/CSS/images on Vercel Edge CDN for 1 hour to cut upstream requests
    const isStaticAsset = /\.(js|css|png|jpg|jpeg|svg|ico|woff2?)$/i.test(incomingUrl.pathname);
    if (isStaticAsset && response.ok) {
      newHeaders.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    }

    // Cache GET search/lyrics API responses for 5 minutes to avoid rate limits
    if (request.method === 'GET' && incomingUrl.pathname.startsWith('/api/') && response.ok) {
      newHeaders.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    }

    if (contentType.includes('text/html') || contentType.includes('javascript')) {
      let text = await response.text();
      text = text.replaceAll('https://lrclib.net', proxyOrigin);

      return new Response(text, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: 'Upstream LRCLIB request failed or timed out', details: err.message }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}
