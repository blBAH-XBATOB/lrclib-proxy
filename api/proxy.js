export const config = {
  runtime: 'edge', // Uses fast Edge runtime, identical to Cloudflare Workers
};

export default async function handler(request) {
  const url = new URL(request.url);

  // Rewrite destination to LRCLIB
  url.hostname = 'lrclib.net';
  url.protocol = 'https:';
  url.port = '';

  // Remove the internal rewrite query param if Vercel adds one
  url.searchParams.delete('path');

  const headers = new Headers(request.headers);
  headers.set('Host', 'lrclib.net');

  // Ensure LRCLIB's required User-Agent is present
  if (!headers.has('User-Agent') || headers.get('User-Agent').includes('Vercel')) {
    headers.set('User-Agent', 'LRCLIB-Proxy/1.0');
  }

  const response = await fetch(url.toString(), {
    method: request.method,
    headers: headers,
    body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
    redirect: 'follow',
  });

  // Return response with CORS enabled
  const newResponse = new Response(response.body, response);
  newResponse.headers.set('Access-Control-Allow-Origin', '*');
  return newResponse;
}
