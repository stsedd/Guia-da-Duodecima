// Guia da Duodécima · iMessage · notificações no aparelho (lógica, sem dependência do Deno).
//
// Chamada pelo gatilho do banco (pg_net) a cada mensagem nova, com o código interno do Vault.
// Monta o aviso de cada destinatário (o banco já tirou quem silenciou, bloqueou, saiu do grupo e a
// própria conta do autor) e manda para cada aparelho inscrito. Inscrições vencidas (404/410) são apagadas.
// As chaves VAPID nascem aqui na primeira vez e vão para o Vault; ninguém precisa copiá-las.
import { enviar, gerarVapid, type Vapid } from './webpush.ts';

export const SUJEITO = 'https://stsedd.github.io/Guia-da-Duodecima/';
export const URL_APP = 'https://stsedd.github.io/Guia-da-Duodecima/principia.html';

export type Destino = { inscricao: string; endpoint: string; p256dh: string; auth: string; perfil: string; perfil_nome: string;
  conversa: string | null; grupo: string | null; grupo_nome: string | null; autor_nome: string; texto: string; foto: boolean; em: string };
export type Deps = {
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: any; error: { message?: string } | null }>;
  enviar?: typeof enviar;
};

const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

// Texto do aviso: tira os códigos internos e a marcação (negrito, spoiler etc.).
export function resumo(texto: string, foto: boolean): { corpo: string; chamar: boolean } {
  let t = String(texto || '').replace(/⟦resp:\d+⟧/g, '').trim();
  if (t === '⟦chamar⟧') return { corpo: 'está chamando a sua atenção!', chamar: true };
  if (/^⟦figp?:[^⟧]+⟧$/.test(t)) return { corpo: 'Figurinha', chamar: false };
  t = t.replace(/\|\|([\s\S]+?)\|\|/g, '▒▒▒').replace(/\*\*|__|~~|`/g, '').replace(/(^|[^*])\*([^*]+)\*/g, '$1$2').replace(/\s+/g, ' ').trim();
  if (foto) t = t ? '📷 ' + t : '📷 Foto';
  return { corpo: t.length > 140 ? t.slice(0, 138) + '…' : t || 'Nova mensagem', chamar: false };
}

export function aviso(d: Destino, maisDeUmPerfil: boolean) {
  const { corpo, chamar } = resumo(d.texto, d.foto);
  const grupo = !!d.grupo;
  const para = maisDeUmPerfil ? ` → ${d.perfil_nome}` : '';
  const titulo = chamar
    ? (grupo ? `${d.autor_nome} chamou a atenção do grupo ${d.grupo_nome}` : `${d.autor_nome} está chamando a sua atenção!`) + para
    : (grupo ? `${d.grupo_nome}` : d.autor_nome) + para;
  const texto = chamar ? 'Toque para abrir o iMessage.' : grupo ? `${d.autor_nome}: ${corpo}` : corpo;
  const alvo = grupo ? `grupo:${d.grupo}` : `dm:${d.conversa}`;
  return {
    titulo, corpo: texto, chamar,
    tag: chamar ? `chamar-${alvo}-${Date.parse(d.em) || Date.now()}` : `imsg-${alvo}`,
    url: `${URL_APP}?imsg=${encodeURIComponent(alvo)}&perfil=${encodeURIComponent(d.perfil)}`,
    imsg: alvo, perfil: d.perfil, em: d.em
  };
}

// Acta Diurna: resposta, menção, citação e convite. Só o perfil público de quem escreveu entra no aviso.
export type DestinoActa = { inscricao: string; endpoint: string; p256dh: string; auth: string; perfil: string; perfil_arroba: string;
  de_nome: string; de_arroba: string; tipo: string; texto: string; foto: boolean; post: number; em: string };
const FRASE_ACTA: Record<string, string> = { resposta: 'respondeu você', mencao: 'mencionou você', citacao: 'citou o seu post' };
export function avisoActa(d: DestinoActa) {
  const t = String(d.texto || '').replace(/\s+/g, ' ').trim();
  const corpo = (d.foto ? '📷 ' : '') + (t.length > 140 ? t.slice(0, 138) + '…' : t || (d.foto ? 'Foto' : 'Post novo'));
  return {
    titulo: `${d.de_nome} ${FRASE_ACTA[d.tipo] || 'escreveu para você'}`, corpo, chamar: false,
    tag: `acta-${d.post}-${d.perfil}`, url: `${URL_APP}?acta=p${d.post}&perfil=${encodeURIComponent(d.perfil)}`,
    acta: `p${d.post}`, perfil: d.perfil, em: d.em
  };
}
const avisoConvite = () => ({ titulo: 'Convite para a Acta Diurna', corpo: 'O mural de Roma está aberto para você. Toque para entrar.', chamar: false,
  tag: 'acta-convite', url: `${URL_APP}?acta=inicio`, acta: 'inicio', em: new Date().toISOString() });

export async function chavesVapid(d: Deps): Promise<(Vapid & { codigo: string }) | null> {
  let { data } = await d.rpc('imsg_push_vapid', {});
  if (!data?.codigo) return null;
  if (!data.publica || !data.privada) {
    const novas = await gerarVapid();
    await d.rpc('imsg_push_guardar_vapid', { publica: novas.publica, privada: novas.privada });
    ({ data } = await d.rpc('imsg_push_vapid', {}));   // outra instância pode ter salvo antes: vale a do Vault
  }
  return data?.publica && data?.privada ? { publica: data.publica, privada: data.privada, sujeito: SUJEITO, codigo: data.codigo } : null;
}

export async function tratar(req: Request, d: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { erro: 'Use POST.' });
  const chaves = await chavesVapid(d);
  if (!chaves) return json(503, { erro: 'Notificações não configuradas.' });
  const pedido = await req.json().catch(() => ({}));
  // Pedido de preparo (o site chama quando ainda não existe chave pública): só gera as chaves.
  if (pedido?.acao === 'preparar') return json(200, { ok: true });
  if (req.headers.get('x-codigo') !== chaves.codigo) return json(403, { erro: 'Código inválido.' });
  if (pedido?.tipo === 'acta' || pedido?.tipo === 'acta-convite') return tratarActa(pedido, d, chaves);
  const tipo = pedido?.tipo === 'grupo' ? 'grupo' : 'dm';
  const id = Number(pedido?.id);
  if (!Number.isInteger(id) || id < 1) return json(400, { erro: 'Mensagem inválida.' });

  const { data, error } = await d.rpc('imsg_push_destinos', { tipo, mensagem: id });
  if (error) return json(500, { erro: error.message });
  const destinos = (data || []) as Destino[];
  // Quem recebe por mais de um personagem na mesma conversa (grupo) vê o nome do personagem no título.
  const porInscricao = new Map<string, Destino[]>();
  for (const x of destinos) porInscricao.set(x.inscricao, [...(porInscricao.get(x.inscricao) || []), x]);
  const validas: string[] = [], vencidas: string[] = [];
  const mandar = d.enviar || enviar;
  await Promise.all([...porInscricao.values()].map(async lista => {
    const x = lista[0];
    const a = aviso(x, lista.length > 1);
    try {
      const r = await mandar({ endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth }, a, chaves,
        { ttl: a.chamar ? 600 : 86400, urgencia: 'high', topico: a.chamar ? undefined : a.tag });
      if (r.vencida) vencidas.push(x.inscricao); else if (r.status < 300) validas.push(x.inscricao);
    } catch (_) { /* um aparelho com problema não atrapalha os outros */ }
  }));
  if (validas.length || vencidas.length) await d.rpc('imsg_push_resultado', { validas, vencidas });
  return json(200, { enviados: validas.length, vencidas: vencidas.length });
}

async function tratarActa(pedido: any, d: Deps, chaves: Vapid): Promise<Response> {
  const convite = pedido.tipo === 'acta-convite';
  const id = convite ? String(pedido.jogador || '') : Number(pedido.id);
  if (convite ? !/^[0-9a-f-]{36}$/i.test(id as string) : !Number.isInteger(id) || (id as number) < 1) return json(400, { erro: 'Aviso inválido.' });
  const { data, error } = await d.rpc(convite ? 'acta_push_convite' : 'acta_push_destinos', convite ? { jogador: id } : { aviso: id });
  if (error) return json(500, { erro: error.message });
  const vistos = new Set<string>(), validas: string[] = [], vencidas: string[] = [];
  const mandar = d.enviar || enviar;
  await Promise.all(((data || []) as DestinoActa[]).filter(x => !vistos.has(x.inscricao) && vistos.add(x.inscricao)).map(async x => {
    const a = convite ? avisoConvite() : avisoActa(x);
    try {
      const r = await mandar({ endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth }, a, chaves, { ttl: 86400, urgencia: 'normal', topico: a.tag });
      if (r.vencida) vencidas.push(x.inscricao); else if (r.status < 300) validas.push(x.inscricao);
    } catch (_) { /* um aparelho com problema não atrapalha os outros */ }
  }));
  if (validas.length || vencidas.length) await d.rpc('imsg_push_resultado', { validas, vencidas });
  return json(200, { enviados: validas.length, vencidas: vencidas.length });
}
