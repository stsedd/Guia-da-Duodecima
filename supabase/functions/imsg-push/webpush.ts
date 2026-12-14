// Guia da Duodécima · Web Push sem bibliotecas (só WebCrypto: funciona no Deno e no Node 20+).
// - VAPID (RFC 8292): JWT ES256 assinado com a chave privada do projeto.
// - Criptografia do conteúdo aes128gcm (RFC 8188 + RFC 8291).

const enc = new TextEncoder();
export const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function deB64url(s: string): Uint8Array {
  const t = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(t), c => c.charCodeAt(0));
}
const juntar = (...partes: Uint8Array[]) => {
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let i = 0; for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
};

// Novo par de chaves VAPID: pública em base64url (65 bytes, formato "raw") e privada em JWK (texto).
export async function gerarVapid(): Promise<{ publica: string; privada: string }> {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey);
  return { publica: b64url(pub), privada: JSON.stringify(jwk) };
}

async function jwtVapid(audiencia: string, sujeito: string, privadaJwk: string, validadeS = 12 * 3600): Promise<string> {
  const chave = await crypto.subtle.importKey('jwk', JSON.parse(privadaJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const cab = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corpo = b64url(enc.encode(JSON.stringify({ aud: audiencia, exp: Math.floor(Date.now() / 1000) + validadeS, sub: sujeito })));
  const assinatura = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave, enc.encode(`${cab}.${corpo}`)));
  return `${cab}.${corpo}.${b64url(assinatura)}`;
}

async function hkdf(sal: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, bytes * 8));
}

// Cifra o conteúdo para a inscrição (p256dh e auth do navegador). Devolve o corpo pronto para o POST.
export async function cifrar(conteudo: Uint8Array, p256dh: string, auth: string, sal = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const uaPub = deB64url(p256dh), segredo = deB64url(auth);
  const efemera = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', efemera.publicKey));
  const uaChave = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const compartilhado = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaChave }, efemera.privateKey, 256));
  const ikm = await hkdf(segredo, compartilhado, juntar(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const chave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, chave, juntar(conteudo, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);   // 4096
  return juntar(sal, rs, new Uint8Array([asPub.length]), asPub, cifrado);
}

export type Inscricao = { endpoint: string; p256dh: string; auth: string };
export type Vapid = { publica: string; privada: string; sujeito: string };

export async function enviar(insc: Inscricao, conteudo: unknown, vapid: Vapid, opcoes: { ttl?: number; urgencia?: string; topico?: string } = {},
                             buscar: typeof fetch = fetch): Promise<{ status: number; vencida: boolean }> {
  const corpo = await cifrar(enc.encode(JSON.stringify(conteudo)), insc.p256dh, insc.auth);
  const aud = new URL(insc.endpoint).origin;
  const jwt = await jwtVapid(aud, vapid.sujeito, vapid.privada);
  const cab: Record<string, string> = {
    'Content-Type': 'application/octet-stream',
    'Content-Encoding': 'aes128gcm',
    'TTL': String(opcoes.ttl ?? 86400),
    'Urgency': opcoes.urgencia || 'high',
    'Authorization': `vapid t=${jwt}, k=${vapid.publica}`
  };
  if (opcoes.topico) cab['Topic'] = opcoes.topico.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  const r = await buscar(insc.endpoint, { method: 'POST', headers: cab, body: corpo });
  await r.body?.cancel?.().catch?.(() => {});
  return { status: r.status, vencida: r.status === 404 || r.status === 410 };
}
