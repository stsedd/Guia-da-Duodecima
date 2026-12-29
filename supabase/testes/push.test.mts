// Testes das notificações do iMessage (Web Push). Rodar: node supabase/testes/push.test.mts
// A criptografia é conferida com a biblioteca de referência http_ece (instalada à parte:
// npm i --prefix /tmp/wp http_ece@1.2.0), decifrando como o navegador faria.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { cifrar, gerarVapid, enviar, b64url, deB64url } from '../functions/imsg-push/webpush.ts';
import { tratar, resumo, aviso, avisoActa } from '../functions/imsg-push/logica.ts';
const ece = createRequire('/tmp/wp/')('http_ece');
const ok = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) process.exitCode = 1; };

// "navegador": par ECDH P-256 e segredo de autenticação
const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
const segredo = crypto.randomBytes(16);
const p256dh = b64url(new Uint8Array(ua.getPublicKey())), auth = b64url(new Uint8Array(segredo));

const msg = { titulo: 'Marcus', corpo: 'Vai ter treino hoje? ção' };
const corpo = await cifrar(new TextEncoder().encode(JSON.stringify(msg)), p256dh, auth);
const claro = ece.decrypt(Buffer.from(corpo), { version: 'aes128gcm', privateKey: ua, authSecret: segredo });
ok('http_ece decifra o que foi cifrado', JSON.parse(claro.toString('utf8')).corpo === msg.corpo);

const v = await gerarVapid();
ok('chave pública VAPID tem 65 bytes', deB64url(v.publica).length === 65 && deB64url(v.publica)[0] === 4);
let pedido;
const r = await enviar({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh, auth }, msg, { ...v, sujeito: 'https://exemplo.test/' }, { ttl: 60 },
  async (url, init) => { pedido = { url, init }; return new Response(null, { status: 201 }); });
ok('envio responde 201 e não vence', r.status === 201 && !r.vencida);
const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(pedido.init.headers.Authorization) || [];
const [h64, p64, s64] = t.split('.');
const carga = JSON.parse(Buffer.from(deB64url(p64)).toString());
ok('JWT com aud = origem do endpoint', carga.aud === 'https://fcm.googleapis.com' && carga.sub === 'https://exemplo.test/' && carga.exp > Date.now() / 1000);
const pub = deB64url(k);
const chavePub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33)) }, format: 'jwk' });
ok('assinatura ES256 confere com a chave pública', crypto.verify('sha256', Buffer.from(`${h64}.${p64}`), { key: chavePub, dsaEncoding: 'ieee-p1363' }, Buffer.from(deB64url(s64))));
ok('cabeçalhos do Web Push', pedido.init.headers['Content-Encoding'] === 'aes128gcm' && pedido.init.headers.TTL === '60');
const claro2 = ece.decrypt(Buffer.from(pedido.init.body), { version: 'aes128gcm', privateKey: ua, authSecret: segredo });
ok('corpo enviado decifra no navegador', JSON.parse(claro2.toString()).titulo === 'Marcus');

// textos do aviso
ok('chamar atenção', resumo('⟦chamar⟧', false).chamar === true);
ok('figurinha', resumo('⟦figp:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa⟧', false).corpo === 'Figurinha');
ok('resposta e marcação somem', resumo('⟦resp:12⟧**oi** ||segredo|| tudo', false).corpo === 'oi ▒▒▒ tudo');
ok('foto com legenda', resumo('olha', true).corpo === '📷 olha');
const base = { inscricao: 'i1', endpoint: 'https://x.test/1', p256dh, auth, perfil: 'p1', perfil_nome: 'Lívia', conversa: 'c1', grupo: null, grupo_nome: null, autor_nome: 'Marcus', texto: 'oi', foto: false, em: new Date().toISOString() };
const a1 = aviso(base, false);
ok('aviso de conversa: título é quem mandou, abre a conversa', a1.titulo === 'Marcus' && a1.corpo === 'oi' && a1.url.includes('imsg=dm%3Ac1') && a1.url.includes('perfil=p1'));
const a2 = aviso({ ...base, conversa: null, grupo: 'g1', grupo_nome: 'Coorte', texto: '⟦chamar⟧' }, false);
ok('chamar no grupo: título com o grupo e tag única', a2.chamar && a2.titulo.includes('Coorte') && a2.tag.startsWith('chamar-'));

// fluxo completo com banco falso
const chamadas = [];
let vault = { codigo: 'abc' };
const rpc = async (fn, a) => {
  chamadas.push(fn);
  if (fn === 'imsg_push_vapid') return { data: vault, error: null };
  if (fn === 'imsg_push_guardar_vapid') { vault = { ...vault, publica: a.publica, privada: a.privada }; return { data: true, error: null }; }
  if (fn === 'imsg_push_destinos') return { data: [base, { ...base, inscricao: 'i2', endpoint: 'https://x.test/velho' }], error: null };
  if (fn === 'imsg_push_resultado') { ok('resultado: 1 válida e 1 vencida', a.validas.join() === 'i1' && a.vencidas.join() === 'i2'); return { data: null, error: null }; }
  return { data: null, error: null };
};
const env = async (insc) => ({ status: insc.endpoint.endsWith('velho') ? 410 : 201, vencida: insc.endpoint.endsWith('velho') });
const req = (h, b) => new Request('https://f/imsg-push', { method: 'POST', headers: h, body: JSON.stringify(b) });
ok('sem código → 403', (await tratar(req({}, { tipo: 'dm', id: 1 }), { rpc, enviar: env })).status === 403);
ok('chaves VAPID geradas e guardadas na 1ª vez', vault.publica && vault.privada && chamadas.includes('imsg_push_guardar_vapid'));
const res = await (await tratar(req({ 'x-codigo': 'abc' }, { tipo: 'dm', id: 5 }), { rpc, enviar: env })).json();
ok('envia aos aparelhos e limpa o vencido', res.enviados === 1 && res.vencidas === 1);

// Acta Diurna: resposta, menção, citação e convite (30/12/2026)
const destActa = { inscricao: 'i1', endpoint: 'https://x.test/a', p256dh: 'p', auth: 'a', perfil: 'pf1', perfil_arroba: 'aurelia', de_nome: 'Cassius', de_arroba: 'cassius', tipo: 'resposta', texto: 'concordo', foto: false, post: 12, em: '2026-12-30T10:00:00Z' };
const aa = avisoActa(destActa);
ok('Acta: título, corpo e endereço', aa.titulo === 'Cassius respondeu você' && aa.corpo === 'concordo' && aa.url.endsWith('?acta=p12&perfil=pf1') && aa.acta === 'p12');
const pedidos = [], enviados = [];
const rpcA = async (fn, a) => {
  pedidos.push([fn, a]);
  if (fn === 'imsg_push_vapid') return { data: vault, error: null };
  if (fn === 'acta_push_destinos') return { data: [destActa, destActa, { ...destActa, inscricao: 'i2', endpoint: 'https://x.test/velho' }], error: null };
  if (fn === 'acta_push_convite') return { data: [{ inscricao: 'i3', endpoint: 'https://x.test/c', p256dh: 'p', auth: 'a' }], error: null };
  return { data: null, error: null };
};
const envA = async (insc, corpo) => { enviados.push(corpo); return env(insc); };
const ra = await (await tratar(req({ 'x-codigo': 'abc' }, { tipo: 'acta', id: 7 }), { rpc: rpcA, enviar: envA })).json();
ok('Acta: um aviso por aparelho e limpa o vencido', ra.enviados === 1 && ra.vencidas === 1 && enviados.length === 2 && pedidos.some(p => p[0] === 'acta_push_destinos' && p[1].aviso === 7));
const rc = await (await tratar(req({ 'x-codigo': 'abc' }, { tipo: 'acta-convite', jogador: 'c0000000-0000-4000-8000-000000000001' }), { rpc: rpcA, enviar: envA })).json();
ok('Acta: convite', rc.enviados === 1 && enviados.at(-1).acta === 'inicio');
ok('Acta: pedido inválido → 400', (await tratar(req({ 'x-codigo': 'abc' }, { tipo: 'acta', id: 'x' }), { rpc: rpcA, enviar: envA })).status === 400 && (await tratar(req({ 'x-codigo': 'abc' }, { tipo: 'acta-convite', jogador: "'" }), { rpc: rpcA, enviar: envA })).status === 400);
ok('Acta: sem código → 403', (await tratar(req({}, { tipo: 'acta', id: 7 }), { rpc: rpcA, enviar: envA })).status === 403);

