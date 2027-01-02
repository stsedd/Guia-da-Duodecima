// Testes das Edge Functions de fotos do iMessage, com banco e storage falsos.
// Rodar: node supabase/testes/funcoes.test.mts (Node 22+).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tratar as enviar, detectar, detectarAudio, limparOrfaos } from '../functions/imsg-foto-enviar/logica.ts';
import { tratar as ler } from '../functions/imsg-foto-ler/logica.ts';
process.chdir(fileURLToPath(new URL('./fotos/', import.meta.url)));
fs.writeFileSync('grande.jpg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1100 * 1024, 7)]));
const O = 'https://stsedd.github.io';
const U = '11111111-1111-4111-8111-111111111111', P = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333';
const ok = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) process.exitCode = 1; };

// formato real
for (const [f, mime, w, h] of [['a.webp','image/webp',800,600],['a.jpg','image/jpeg',800,600],['a.png','image/png',800,600],['lossless.webp','image/webp',300,200],['alpha.webp','image/webp',640,480]]) {
  const i = detectar(new Uint8Array(fs.readFileSync(f)));
  ok(`detecta ${f}`, i?.mime === mime && i.largura === w && i.altura === h);
}
ok('recusa gif', detectar(new Uint8Array(fs.readFileSync('a.gif'))) === null);
ok('recusa texto com nome .webp', detectar(new Uint8Array(fs.readFileSync('falso.webp'))) === null);

// banco e storage falsos
function falso(op = {}) {
  const s = { cota: 0, teto: op.teto ?? 1e9, leituras: 0, tetoLeituras: op.tetoLeituras ?? 1e9, porProvedor: {}, reservas: new Map(), objetos: new Map(), msgs: 0, chamadas: [], removidos: [] };
  s.deps = {
    origem: O,
    provedor: op.provedor || 'supabase',
    r2Ativo: op.r2Ativo ?? true,
    usuario: async t => t === 'bom' ? U : t === 'outro' ? '99999999-9999-4999-8999-999999999999' : null,
    rpc: async (fn, a) => {
      s.chamadas.push(fn);
      if (fn === 'imsg_anexo_reservar') {
        if (a.jogador !== U) return { data: null, error: { code: '42501', message: 'Esta conversa não é deste perfil.' } };
        const k = a.jogador + a.idem;
        if (s.reservas.has(k)) { const r = s.reservas.get(k); return { data: { ...r, repetido: true }, error: null }; }
        if (s.cota + a.bytes > s.teto) return { data: null, error: { code: 'IM001', message: 'O espaço para fotos do iMessage acabou.' } };
        s.cota += a.bytes;
        const r = { id: crypto.randomUUID(), provedor: a.provedor, chave: `c/${a.conversa}/${crypto.randomUUID()}.webp`, estado: 'reservado', bytes: a.bytes, largura: a.largura };
        s.reservas.set(k, r); return { data: { ...r, repetido: false }, error: null };
      }
      if (fn === 'imsg_anexo_publicar') {
        const r = [...s.reservas.values()].find(x => x.id === a.anexo);
        if (op.publicarFalha) return { data: null, error: { code: '42501', message: 'Não é possível enviar mensagens nesta conversa.' } };
        if (r.estado !== 'anexado') { if (!s.objetos.has(r.chave)) return { data: null, error: { code: '22023', message: 'não chegou' } }; r.estado = 'anexado'; r.msg = ++s.msgs; }
        return { data: { id: r.msg, texto: a.texto, anexo: { id: r.id, largura: r.largura } }, error: null };
      }
      if (fn === 'imsg_anexo_desistir') { for (const [k, r] of s.reservas) if (r.id === a.anexo && r.estado === 'reservado') { s.reservas.delete(k); s.cota -= r.bytes; } return { data: null, error: null }; }
      if (fn === 'imsg_anexo_orfaos') return { data: [], error: null };
      if (fn === 'imsg_r2_reservar_leituras') { if (s.leituras + a.n > s.tetoLeituras) return { data: false, error: null }; s.leituras += a.n; return { data: true, error: null }; }
      if (fn === 'imsg_anexos_legiveis') return { data: a.jogador === U ? a.ids.map(id => ({ id, provedor: op.lerDe || 'supabase', chave: 'c/x/' + id + '.webp', largura: 10, altura: 20 })) : [], error: null };
      return { data: null, error: { message: 'fn?' } };
    },
    guardar: async (prov, k, b, m, upsert) => { if (op.uploadFalha) return { error: { message: 'boom' } }; if (s.objetos.has(k) && !upsert) return { error: { message: 'exists' } }; s.objetos.set(k, b.length); s.porProvedor[k] = prov; return { error: null }; },
    remover: async (prov, ks) => { ks.forEach(k => { s.removidos.push(prov + ':' + k); s.objetos.delete(k); }); },
    assinar: async (prov, ks, seg) => ({ data: ks.map(k => ({ path: k, signedUrl: `https://${prov}/sign/${k}?exp=${seg}`, error: null })), error: null }),
    depois: p => p
  };
  return s;
}
function pedido(arquivo, { token = 'bom', origem = O, idem = '44444444-4444-4444-8444-444444444444', nome = 'foto.webp', extra = {} } = {}) {
  const f = new FormData();
  if (arquivo) f.set('foto', new Blob([fs.readFileSync(arquivo)]), nome);
  f.set('perfil', P); f.set('conversa', C); f.set('idem', idem); f.set('texto', 'legenda');
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  const h = { authorization: `Bearer ${token}` }; if (origem) h.origin = origem;
  return new Request('https://f/imsg-foto-enviar', { method: 'POST', headers: h, body: f });
}

// CORS
let s = falso();
let r = await enviar(new Request('https://f', { method: 'OPTIONS', headers: { origin: O } }), s.deps);
ok('pré-voo da origem do Guia', r.status === 204 && r.headers.get('access-control-allow-origin') === O);
r = await enviar(new Request('https://f', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), s.deps);
ok('pré-voo de outra origem recusado', r.status === 403 && !r.headers.get('access-control-allow-origin'));
r = await enviar(pedido('a.webp', { origem: 'https://evil.example' }), s.deps);
ok('POST de outra origem recusado sem tocar no banco', r.status === 403 && s.chamadas.length === 0);
r = await enviar(pedido('a.webp', { token: 'ruim' }), s.deps);
ok('sem sessão válida → 401', r.status === 401 && s.chamadas.length === 0);

// participante envia
s = falso(); r = await enviar(pedido('a.webp'), s.deps); let j = await r.json();
ok('participante envia (200, mensagem com anexo)', r.status === 200 && j.mensagem?.anexo?.id && s.objetos.size === 1);
const cota1 = s.cota;
r = await enviar(pedido('a.webp'), s.deps); let j2 = await r.json();
ok('reenvio idempotente: mesma mensagem, sem novo objeto nem cota', r.status === 200 && j2.mensagem.id === j.mensagem.id && s.objetos.size === 1 && s.cota === cota1);
// fora da conversa
s = falso(); r = await enviar(pedido('a.webp', { token: 'outro' }), s.deps);
ok('fora da conversa → 403, nada sobe', r.status === 403 && s.objetos.size === 0);
// tamanho e formato
s = falso(); r = await enviar(pedido('grande.jpg'), s.deps);
ok('arquivo acima de 1 MB → 413, sem reservar', r.status === 413 && !s.chamadas.includes('imsg_anexo_reservar'));
r = await enviar(pedido('a.gif', { nome: 'foto.webp' }), s.deps);
ok('GIF com nome .webp → 415', r.status === 415);
r = await enviar(pedido('falso.webp'), s.deps);
ok('texto disfarçado de .webp → 415', r.status === 415 && s.objetos.size === 0);
for (const f of ['a.jpg', 'a.png']) { s = falso(); r = await enviar(pedido(f), s.deps); ok(`aceita ${f}`, r.status === 200); }
// cota esgotada
s = falso({ teto: 500 }); r = await enviar(pedido('a.webp'), s.deps); j = await r.json();
ok('cota esgotada → 409 com mensagem clara', r.status === 409 && j.codigo === 'cota' && /acabou/.test(j.erro) && s.objetos.size === 0);
// falhas limpam órfãos e devolvem a cota
s = falso({ uploadFalha: true }); r = await enviar(pedido('a.webp'), s.deps);
ok('falha no upload: devolve a cota', r.status === 502 && s.cota === 0 && s.reservas.size === 0);
s = falso({ publicarFalha: true }); r = await enviar(pedido('a.webp'), s.deps);
ok('falha ao publicar: apaga o objeto e devolve a cota', r.status === 403 && s.objetos.size === 0 && s.removidos.length === 1 && s.cota === 0);
// campos inválidos
s = falso(); r = await enviar(pedido('a.webp', { extra: { perfil: 'x' } }), s.deps);
ok('perfil inválido → 400', r.status === 400);

// áudio
const bin = (...p) => new Uint8Array(Buffer.concat([...p.map(x => typeof x === 'string' ? Buffer.from(x, 'latin1') : Buffer.from(x)), Buffer.alloc(200)]));
const webm = (codec) => bin([0x1a, 0x45, 0xdf, 0xa3], '\x01\x00B\x82\x84webm', '.'.repeat(80), codec);
const mp4 = (...t) => bin([0, 0, 0, 24], 'ftypmp42', '.'.repeat(60), ...t.map(x => 'hdlr\0\0\0\0\0\0\0\0' + x));
const ogg = bin('OggS', '.'.repeat(24), 'OpusHead');
ok('detecta webm, ogg e mp4 só com som', detectarAudio(webm('A_OPUS'))?.mime === 'audio/webm' && detectarAudio(ogg)?.mime === 'audio/ogg' && detectarAudio(mp4('soun'))?.mime === 'audio/mp4');
ok('recusa vídeo em webm e mp4', !detectarAudio(webm('V_VP9 A_OPUS')) && !detectarAudio(mp4('soun', 'vide')) && !detectarAudio(mp4()));
ok('recusa imagem enviada como áudio', !detectarAudio(new Uint8Array(fs.readFileSync('a.webp'))));
const pedAudio = (b, extra = {}) => { const f = new FormData(); f.set('audio', new Blob([b])); for (const [k, v] of Object.entries({ perfil: P, conversa: C, idem: crypto.randomUUID(), texto: '', duracao: '12', onda: '0123456789', ...extra })) f.set(k, v); return new Request('https://f', { method: 'POST', headers: { authorization: 'Bearer bom', origin: O }, body: f }); };
s = falso(); const rpcA = s.deps.rpc; let reserva; s.deps.rpc = (fn, a) => { if (fn === 'imsg_anexo_reservar') reserva = a; return rpcA(fn, a); };
r = await enviar(pedAudio(webm('A_OPUS')), s.deps);
ok('envia áudio com duração e onda', r.status === 200 && reserva.duracao === 12 && reserva.onda === '0123456789' && reserva.mime === 'audio/webm' && reserva.largura === null);
r = await enviar(pedAudio(webm('A_OPUS'), { duracao: '400' }), s.deps); ok('áudio longo demais → 400', r.status === 400);
r = await enviar(pedAudio(webm('A_OPUS'), { onda: '<b>' }), s.deps); ok('onda inválida → 400', r.status === 400);
r = await enviar(pedAudio(new Uint8Array(3 * 1024 * 1024 + 1)), s.deps); ok('áudio acima de 3 MB → 413', r.status === 413);

// leitura
s = falso();
const lerReq = (token, ids, origem = O) => new Request('https://f/imsg-foto-ler', { method: 'POST', headers: { authorization: `Bearer ${token}`, origin: origem, 'content-type': 'application/json' }, body: JSON.stringify({ ids }) });
const A = '55555555-5555-4555-8555-555555555555';
r = await ler(lerReq('bom', [A]), s.deps); j = await r.json();
ok('participante recebe URL assinada de 5 min', r.status === 200 && /exp=300/.test(j.fotos[A]?.url) && j.validade === 300);
r = await ler(lerReq('outro', [A]), s.deps); j = await r.json();
ok('fora da conversa não recebe URL', r.status === 200 && !j.fotos[A] && j.negadas.includes(A));
r = await ler(lerReq('ruim', [A]), s.deps);
ok('leitura sem sessão → 401', r.status === 401);
r = await ler(lerReq('bom', [A], 'https://evil.example'), s.deps);
ok('leitura de outra origem → 403', r.status === 403);
// nova tentativa depois de falha: mesma idem, uma mensagem só, nenhum objeto sobrando
s = falso({ uploadFalha: true }); r = await enviar(pedido('a.webp'), s.deps);
s.deps.guardar = async (p2, k, b) => { s.objetos.set(k, b.length); return { error: null }; };
r = await enviar(pedido('a.webp'), s.deps); j = await r.json();
const r3 = await enviar(pedido('a.webp'), s.deps); const j3 = await r3.json();
ok('falha e nova tentativa: 1 mensagem, 1 objeto, cota de 1 foto', r.status === 200 && j3.mensagem.id === j.mensagem.id && s.objetos.size === 1 && s.cota === fs.statSync('a.webp').size);
// limpeza de órfãos
s = falso(); s.objetos.set('c/x/velho.webp', 10);
let desistiu = 0; const rpc0 = s.deps.rpc;
s.deps.rpc = async (fn, a) => fn === 'imsg_anexo_orfaos' ? { data: [{ id: 'o1', provedor: 'supabase', chave: 'c/x/velho.webp' }, { id: 'o2', provedor: 'r2', chave: 'c/x/r2.webp' }], error: null } : fn === 'imsg_anexo_desistir' ? (desistiu++, { data: null, error: null }) : rpc0(fn, a);
await limparOrfaos(s.deps);
ok('órfãos do Supabase e do R2 apagados e devolvidos', !s.objetos.has('c/x/velho.webp') && desistiu === 2 && s.removidos.includes('r2:c/x/r2.webp'));

// Cloudflare R2
s = falso({ provedor: 'r2' }); r = await enviar(pedido('a.webp'), s.deps);
ok('com o R2 ligado, a foto nova vai para o R2', r.status === 200 && Object.values(s.porProvedor)[0] === 'r2');
s = falso({ lerDe: 'r2' }); r = await ler(lerReq('bom', [A]), s.deps); j = await r.json();
ok('leitura do R2 conta o link no mês', r.status === 200 && j.fotos[A]?.url.startsWith('https://r2/') && s.leituras === 1);
s = falso({ lerDe: 'r2', tetoLeituras: 0 }); r = await ler(lerReq('bom', [A]), s.deps); j = await r.json();
ok('no teto de leituras do mês, nenhum link sai (nada a cobrar)', r.status === 200 && !j.fotos[A] && /próximo/.test(j.aviso || ''));
s = falso({ lerDe: 'r2', r2Ativo: false }); r = await ler(lerReq('bom', [A]), s.deps); j = await r.json();
ok('R2 desligado: fotos do R2 não são assinadas', r.status === 200 && !j.fotos[A]);
const raiz = fileURLToPath(new URL("../functions/", import.meta.url));
ok('armazem.ts idêntico nas duas funções', fs.readFileSync(raiz + 'imsg-foto-enviar/armazem.ts', 'utf8') === fs.readFileSync(raiz + 'imsg-foto-ler/armazem.ts', 'utf8'));
