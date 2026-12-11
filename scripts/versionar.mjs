#!/usr/bin/env node
/* Versão automática dos arquivos (11/12/2026).
   Troca o "?v=…" de cada .js/.css local nas páginas pela impressão digital do conteúdo
   (8 letras do SHA-1). Arquivo mudou → número muda → o navegador baixa o novo; arquivo igual
   → número igual → continua no cache. Só mexe nos links: não toca em dados, banco ou backup.
   Uso: node scripts/versionar.mjs   (o GitHub roda sozinho a cada push no main) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGINAS = ['principia.html', 'index.html', 'cartao.html'];
const RE = /((?:src|href)=")([^"?#:]+\.(?:js|css|webmanifest))\?v=([^"&#]*)(")/g;
const hash = f => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8);

let total = 0;
for (const pagina of PAGINAS) {
  const caminho = join(raiz, pagina);
  if (!existsSync(caminho)) continue;
  const antes = readFileSync(caminho, 'utf8');
  let trocas = 0;
  const depois = antes.replace(RE, (tudo, a, arq, v, z) => {
    const f = join(dirname(caminho), arq);
    if (!existsSync(f)) return tudo;
    const novo = hash(f);
    if (novo === v) return tudo;
    trocas++;
    return `${a}${arq}?v=${novo}${z}`;
  });
  if (trocas) { writeFileSync(caminho, depois); console.log(`${pagina}: ${trocas} versão(ões) atualizada(s)`); }
  total += trocas;
}
if (!total) console.log('Versões já estavam em dia.');
