export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  const incomingUrl = new URL(request.url);
  const proxyOrigin = incomingUrl.origin;

  // Build target URL for LRCLIB
  const targetUrl = new URL(request.url);
  targetUrl.hostname = 'lrclib.net';
  targetUrl.protocol = 'https:';
  targetUrl.port = '';
  targetUrl.searchParams.delete('path');

  const headers = new Headers(request.headers);
  headers.set('Host', 'lrclib.net');
  
  // Remove Accept-Encoding so LRCLIB sends uncompressed text we can rewrite
  headers.delete('Accept-Encoding');

  // Ensure LRCLIB's required User-Agent is present
  if (!headers.has('User-Agent') || headers.get('User-Agent').includes('Vercel')) {
    headers.set('User-Agent', 'LRCLIB-Proxy/1.0');
  }

  const response = await fetch(targetUrl.toString(), {
    method: request.method,
    headers: headers,
    body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
    redirect: 'follow',
  });

  const contentType = response.headers.get('content-type') || '';
  const newHeaders = new Headers(response.headers);
  newHeaders.set('Access-Control-Allow-Origin', '*');
  
  // Remove Content-Length and Content-Encoding since we may modify the body
  newHeaders.delete('Content-Length');
  newHeaders.delete('Content-Encoding');

  // Rewrite hardcoded domain URLs inside HTML and JS bundles
  if (contentType.includes('text/html') || contentType.includes('javascript')) {
    let text = await response.text();
    text = text.replaceAll('https://lrclib.net', proxyOrigin);
    
    return new Response(text, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  }

  // Pass API JSON responses, CSS, and binary assets through directly
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}
