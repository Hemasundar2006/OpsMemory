const upstream = 'https://opsmemory-j1al.onrender.com';
const routes = /^\/api\/(?:session(?:\/(?:login|logout))?|tickets(?:\/(?:preview|notifications(?:\/\d+\/read)?|OPS-[a-f0-9]{32}(?:\/(?:search|resolve|feedback))?))?|assistant\/turn|graph-summary)$/i;

function json(status, detail) {
  return Response.json({detail}, {status, headers: {'Cache-Control': 'no-store'}});
}

async function proxy(request) {
  const input = new URL(request.url);
  const path = input.searchParams.get('target') || '';
  if (!routes.test(path)) return json(404, 'Unknown API route.');
  const headers = new Headers({Accept:'application/json'});
  const token = (request.headers.get('cookie') || '').match(/(?:^|;\s*)(opsmemory_session=[A-Za-z0-9_-]{32,100})(?=;|$)/)?.[1];
  if (token) headers.set('Cookie',token);
  let body;
  if (request.method === 'POST') {
    const origin = request.headers.get('origin');
    if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return json(403,'Use the OpsMemory site to submit this request.');
    let actual;
    try { actual = new URL(origin); } catch { return json(403,'Invalid origin.'); }
    if (actual.protocol !== 'https:' || actual.host !== input.host) return json(403, 'Use the OpsMemory site to submit this request.');
    if (request.headers.get('content-type')?.split(';')[0].toLowerCase() !== 'application/json') return json(415,'JSON is required.');
    if (Number(request.headers.get('content-length') || 0) > 16384) return json(413,'Request too large.');
    body = await request.text();
    if (new TextEncoder().encode(body).length > 16384) return json(413,'Request too large.');
    headers.set('Content-Type','application/json');
    headers.set('Origin',upstream);
  }
  try {
    const res = await fetch(upstream + path,{method:request.method,headers,body,redirect:'error',signal:AbortSignal.timeout(55000)});
    const output = new Headers({'Content-Type':res.headers.get('content-type') || 'application/json','Cache-Control':'no-store'});
    const cookie = res.headers.get('set-cookie');
    if (cookie?.startsWith('opsmemory_session=') && !/;\s*domain=/i.test(cookie)) output.set('Set-Cookie',cookie);
    return new Response(res.body,{status:res.status,headers:output});
  } catch { return json(502,'OpsMemory could not reach the API. Try again.'); }
}

export const GET=proxy;
export const POST=proxy;
