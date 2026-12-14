// Testes da Edge Function de figurinhas do iMessage, com banco e storage falsos.
// Rodar: node supabase/testes/figurinhas.test.mts (Node 22+).
import fs from 'node:fs';
import { tratar, detectar, inicioSemana } from '../functions/imsg-figurinha/logica.ts';
process.chdir(new URL('./fotos/', import.meta.url).pathname);
const O = 'https://stsedd.github.io';
const U = '11111111-1111-4111-8111-111111111111';
const ok = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) process.exitCode = 1; };
const ler = f => new Uint8Array(fs.readFileSync(f));

ok('webp estático', detectar(ler('fig.webp'))?.animada === false);
ok('webp animado é detectado', detectar(ler('anim.webp'))?.animada === true);
ok('png animado (APNG) é detectado', detectar(ler('anim.png'))?.animada === true);
ok('png comum não é animado', detectar(ler('a.png'))?.animada === false);
ok('gif recusado', detectar(ler('a.gif')) === null);

const s1 = inicioSemana(new Date('2026-12-17T15:30:00Z'));   // quinta
const s2 = inicioSemana(new Date('2026-12-14T00:00:01Z'));   // segunda
ok('semana começa na segunda 0h UTC', s1.datetime === '20261214T000000Z' && s2.datetime === s1.datetime);
ok('vale até a segunda seguinte', s1.ate === Date.UTC(2026, 11, 21));

function falso(op = {}) {
  const s = { figs: new Map(), salvas: 0, objetos: new Map(), cache: [], datetimes: [], leituras: 0, chamadas: [] };
  s.deps = {
    origem: O, provedor: op.provedor || 'r2', r2Ativo: op.r2Ativo ?? true,
    agora: () => new Date('2026-12-16T12:00:00Z'),
    usuario: async t => t === 'bom' ? U : null,
    rpc: async (fn, a) => {
      s.chamadas.push(fn);
      if (fn === 'imsg_fig_reservar') {
        for (const f of s.figs.values()) if (f.idem === a.idem) return { data: { ...f, repetido: true }, error: null };
        if (s.salvas >= 50) return { data: null, error: { code: 'IM002', message: 'Você já tem 50 figurinhas.' } };
        const id = crypto.randomUUID();
        const f = { id, provedor: a.provedor, chave: `f/${id}.webp`, estado: 'reservada', idem: a.idem, largura: a.largura, altura: a.altura };
        s.figs.set(id, f);
        return { data: { ...f, repetido: false }, error: null };
      }
      if (fn === 'imsg_fig_publicar') { const f = s.figs.get(a.fig); f.estado = 'pronta'; s.salvas++; return { data: { id: f.id }, error: null }; }
      if (fn === 'imsg_fig_desistir') { s.figs.delete(a.fig); return { data: { ok: true }, error: null }; }
      if (fn === 'imsg_fig_orfas') return { data: [], error: null };
      if (fn === 'imsg_fig_legiveis') return { data: [...s.figs.values()].filter(f => a.ids.includes(f.id) && f.estado === 'pronta'), error: null };
      if (fn === 'imsg_r2_reservar_leituras') { s.leituras += a.n; return { data: s.leituras <= (op.tetoLeituras ?? 1e9), error: null }; }
      return { data: null, error: { message: 'rpc desconhecida ' + fn } };
    },
    guardar: async (p, k, b, m, up, cache) => { if (op.falharUpload) return { error: { message: 'x' } }; s.objetos.set(k, b); s.cache.push(cache); return { error: null }; },
    remover: async (p, ks) => { ks.forEach(k => s.objetos.delete(k)); },
    assinar: async (p, ks, seg, dt) => { s.datetimes.push(dt); return { data: ks.map(k => ({ path: k, signedUrl: `https://r2/${k}?d=${dt}&e=${seg}`, error: null })), error: null }; }
  };
  return s;
}
const pedidoCriar = (arquivo, idem = crypto.randomUUID(), token = 'bom') => {
  const f = new FormData();
  f.set('figurinha', new Blob([fs.readFileSync(arquivo)]), 'x'); f.set('idem', idem);
  return new Request('https://f/imsg-figurinha', { method: 'POST', headers: { origin: O, authorization: 'Bearer ' + token }, body: f });
};
const pedidoLer = ids => new Request('https://f/imsg-figurinha', { method: 'POST', headers: { origin: O, authorization: 'Bearer bom', 'content-type': 'application/json' }, body: JSON.stringify({ ids }) });

let s = falso();
ok('sem sessão → 401', (await tratar(pedidoCriar('fig.webp', undefined, 'ruim'), s.deps)).status === 401);
ok('outra origem → 403', (await tratar(new Request('https://f', { method: 'POST', headers: { origin: 'https://mal.com' } }), s.deps)).status === 403);
ok('pré-voo → 204', (await tratar(new Request('https://f', { method: 'OPTIONS', headers: { origin: O } }), s.deps)).status === 204);
const idem = crypto.randomUUID();
let r = await tratar(pedidoCriar('fig.webp', idem), s.deps); let j = await r.json();
ok('cria figurinha', r.status === 200 && s.objetos.size === 1 && j.figurinha?.id);
ok('arquivo guardado com cache de 1 ano', /max-age=31536000/.test(s.cache[0]));
r = await tratar(pedidoCriar('fig.webp', idem), s.deps); const j2 = await r.json();
ok('reenvio com mesmo idem devolve a mesma, sem subir de novo', j2.figurinha.id === j.figurinha.id && s.objetos.size === 1 && s.cache.length === 1);
ok('animada recusada (webp)', (await tratar(pedidoCriar('anim.webp'), s.deps)).status === 415);
ok('animada recusada (png)', (await tratar(pedidoCriar('anim.png'), s.deps)).status === 415);
ok('maior que 512 recusada', (await tratar(pedidoCriar('grande-dim.webp'), s.deps)).status === 400);
ok('mais de 100 KB recusada', (await tratar(pedidoCriar('grande.jpg'), s.deps)).status === 413);
ok('gif recusado', (await tratar(pedidoCriar('a.gif'), s.deps)).status === 415);

r = await tratar(pedidoLer([j.figurinha.id, '99999999-9999-4999-8999-999999999999']), s.deps); let l = await r.json();
ok('lê: link assinado com a data da semana', l.figs[j.figurinha.id]?.url.includes('d=20261214T000000Z') && l.figs[j.figurinha.id].ate === Date.UTC(2026, 11, 21));
ok('lê: id desconhecido vai em negadas', l.negadas.length === 1);
const u1 = l.figs[j.figurinha.id].url;
l = await (await tratar(pedidoLer([j.figurinha.id]), s.deps)).json();
ok('link idêntico no mesmo período (o navegador reaproveita o cache)', l.figs[j.figurinha.id].url === u1);
ok('cada link entregue conta no teto do R2', s.leituras === 2);

s.salvas = 50;
r = await tratar(pedidoCriar('fig.webp'), s.deps);
ok('coleção cheia (50) → 409 cheia', r.status === 409 && (await r.json()).codigo === 'cheia');

s = falso({ falharUpload: true });
r = await tratar(pedidoCriar('fig.webp'), s.deps);
ok('falha no upload desiste da reserva', r.status === 502 && s.figs.size === 0 && s.chamadas.includes('imsg_fig_desistir'));

s = falso({ tetoLeituras: 0 });
const c = await (await tratar(pedidoCriar('fig.webp'), s.deps)).json();
l = await (await tratar(pedidoLer([c.figurinha.id]), s.deps)).json();
ok('teto de leituras do mês: não entrega link e avisa', !l.figs[c.figurinha.id] && l.aviso);

s = falso({ provedor: 'supabase', r2Ativo: false });
const c2 = await (await tratar(pedidoCriar('fig.webp'), s.deps)).json();
l = await (await tratar(pedidoLer([c2.figurinha.id]), s.deps)).json();
ok('Supabase: assina sem data fixa, vale 7 dias', l.figs[c2.figurinha.id] && s.datetimes[0] === undefined && s.leituras === 0);
