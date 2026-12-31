/* GUIA DA DUODÉCIMA · Texto das habilidades em blocos.
   Os textos do Core chegam corridos (cabeçalhos, itens "Rótulo: efeito", gatilhos "…: +1 ponto",
   avisos ⚠️ e regras finais, tudo no mesmo parágrafo). Aqui o texto é quebrado em frases e
   reorganizado em: parágrafo, título, lista de itens com rótulo (com sub-rótulos como "Dano:"),
   gatilhos com o valor ao lado, avisos e regras gerais. Nada do conteúdo é alterado. */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const MAI = 'A-ZÁÉÍÓÚÂÊÔÃÕÇÀ';

  // Títulos que chegam colados no começo de uma frase ("Ganho de Imperium Uma prole…").
  // O nome próprio do título não engole a palavra que abre a frase seguinte (Uma, A, O…).
  const INICIO = '(?:Uma|Um|A|O|As|Os|Para|Cada|Sempre|Quando|Se|Ao|Duas|Dois|Ela|Ele|Em|No|Na)\\b';
  const NOME = `[${MAI}][^ :.]*(?: (?!${INICIO})[${MAI}][^ :.]*){0,2}`;
  const MINUS = '[a-zà-ÿ-]+(?: [a-zà-ÿ-]+){0,3}';
  const TITULO_COLADO = new RegExp(
    `^(Mini ficha d(?:o|a|os|as|e) ${MINUS}|Possíveis ações d(?:o|a|os|as) ${MINUS}|Ensinamentos disponíveis|Mecânica de Acúmulo|Acúmulo|Efeitos|` +
    `Ganho de ${NOME}|Uso de ${NOME}|Gasto de ${NOME}|Perda de ${NOME})` +
    `\\s*:?\\s+(?=[${MAI}0-9])`);
  // "Acúmulo" e "Efeitos" só viram título quando o que vem depois é um item "Rótulo: …".
  const TITULO_PEDE_ITEM = /^(Acúmulo|Efeitos|Mecânica de Acúmulo)$/;
  // Rótulo de item: curto, sem vírgula e sem cara de oração ("Quando…", "Ao criar…").
  const ROTULO_RUIM = /^(?:Quando|Se|Caso|Ao|Enquanto|Sempre|Após|Para|Em todas|Depois)\b|,|\b(?:e|ou|de|que|se|quando|como|em)$/i;
  const palavras = s => (String(s).match(/[A-Za-zÀ-ÿ]+/g) || []).length;
  // Só a primeira letra do efeito do item (ex.: "2 pontos: ataques…" → "Ataques…").
  const maiuscula = s => String(s).replace(/^[a-zà-ÿ]/, c => c.toUpperCase());
  // Sub-rótulos que pertencem ao item anterior (ficha dos arautos: "Arauto menor: HP… Dano: …").
  const SUB = /^(Dano|HP|Alcance|Duração|Custo|Área|Deslocamento|Usos|Cura|CA|Defesa|Resistência|Limite|Ação|Requisito)$/i;
  // Frases de regra geral (encerram a lista de itens e vão para o fim, em tom de nota).
  const REGRA = new RegExp('^(A barra|A prole (?:só pode|pode acumular|pode ter)|A prole não|Apenas uma|Pontos podem|Falhas|Os pontos|Todos os pontos|As marcas|Não ignora|Se houver|Sozinh[oa],|' +
    'Quando uma [^ ]+ (?:Primordial|é usada)|O máximo|Uma mesma|Cada marca|Após mais|O acúmulo|Conquistas triviais|O ponto só|Caso a prole|' +
    `[${MAI}][^ ]* desaparece|[${MAI}][^ ]+ [${MAI}][^ ]* desaparece|Raiva do Trovão não|Imperium desaparece)`);

  function frases(texto) {
    let t = String(texto || '').replace(/\r/g, '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    t = t.replace(/([.!?;])(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/g, '$1 ');           // frases coladas
    t = t.replace(/([a-zà-ÿ]{4})([A-ZÁÉÍÓÚ][a-zà-ÿ]{3,})/g, '$1. $2');  // "passamDesesperança"
    t = t.replace(/(\d+)\s+·\s+([^·.:]{2,40}?)\s+·\s+/g, '\n$1 – $2: ');  // tabela "1 · Nome · efeito"
    t = t.replace(/;\s+(?=\d+\+?\s+[^:;.]{1,20}:)/g, '.\n');             // "2+ Tensão: …; 3+ Tensão: …"
    t = t.replace(/\s*⚠️?\s*/g, '\n⚠ ').replace(/\s+[·•]\s+|^[·•]\s+/g, '\n'); // avisos e separadores
    const out = [];
    for (const bloco of t.split('\n')) {
      // Quebra em ". " antes de maiúscula/número, sem cortar "1d6 + Fé." no meio de nada.
      for (const f of bloco.split(new RegExp(`(?<=[.!?])\\s+(?=[${MAI}0-9⚠"“(])`))) {
        const x = f.trim();
        if (x) out.push(x);
      }
    }
    return out;
  }

  // Classifica as frases em nós: p, h, item {rotulo, texto, sub[]}, ganho {texto, valor}, aviso, regra.
  function analisar(texto) {
    const nos = [];
    let item = null;
    const fechar = () => { item = null; };
    const fs = frases(texto);
    for (let i = 0; i < fs.length; i++) {
      let f = fs[i];
      if (f.startsWith('⚠')) { fechar(); nos.push({ t: 'aviso', texto: f.replace(/^⚠\s*/, '') }); continue; }
      // Título colado no começo.
      const mt = f.match(TITULO_COLADO);
      if (mt) {
        const resto = f.slice(mt[0].length);
        const nome = mt[1];
        if (!TITULO_PEDE_ITEM.test(nome) || /^[^.:]{1,90}:/.test(resto) || /^\d/.test(resto)) {
          fechar(); nos.push({ t: 'h', texto: nome.replace(/:$/, '') }); f = resto;
        }
      }
      // "Fulano recebe X quando: …" → título + resto.
      const mq = f.match(/^([^.:]{3,70} quando):\s+(.+)$/);
      if (mq) { fechar(); nos.push({ t: 'h', texto: mq[1] }); f = mq[2]; }
      // Fragmento curto sem ponto no meio do texto (ex.: "Ascensão Coletiva" antes de "·").
      if (i < fs.length - 1 && f.length <= 45 && !/[.:!?]$/.test(f) && !/:/.test(f) && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(f)) { fechar(); nos.push({ t: 'h', texto: f }); continue; }
      // Gatilho de ganho: "…: +1 ponto." / "…: +2 pontos por rodada."
      const mg = f.match(/^(.{3,220}?):\s*([+−-]\s?\d+\s*pontos?(?:\s+(?:adiciona(?:l|is)|extras?))?(?:\s+(?:por|a cada)\s+[^.]{1,40})?)\.?$/i);
      if (mg) { fechar(); nos.push({ t: 'ganho', texto: mg[1], valor: mg[2].replace(/\s+/g, ' ') }); continue; }
      // Item "Rótulo: efeito" (rótulo curto, sem ponto; até 4 palavras).
      const mi = f.match(/^([^.:;]{1,60}?):\s+(.+)$/);
      if (mi && !ROTULO_RUIM.test(mi[1].trim()) && palavras(mi[1]) <= 4) {
        const rotulo = mi[1].trim();
        if (item && SUB.test(rotulo)) { item.sub.push({ rotulo, texto: mi[2] }); continue; }
        item = { t: 'item', rotulo, texto: mi[2], sub: [] };
        nos.push(item);
        continue;
      }
      if (REGRA.test(f)) { fechar(); nos.push({ t: 'regra', texto: f }); continue; }
      if (item) { item.texto += ' ' + f; continue; }
      const ult = nos[nos.length - 1];
      if (ult && ult.t === 'p' && ult.texto.length < 260) ult.texto += ' ' + f;
      else nos.push({ t: 'p', texto: f });
    }
    // "Estágios Líquido: … Sólido: … Gasoso: …" → título "Estágios" + itens de uma palavra.
    for (let i = 0; i < nos.length - 1; i++) {
      const a = nos[i], b = nos[i + 1];
      const m = a.t === 'item' && a.rotulo.match(new RegExp(`^([${MAI}][a-zà-ÿ]+) ([${MAI}][a-zà-ÿ]+)$`));
      if (m && b.t === 'item' && palavras(b.rotulo) === 1) { nos.splice(i, 1, { t: 'h', texto: m[1] }, { ...a, rotulo: m[2] }); i++; }
    }
    return nos;
  }

  // Termos clicáveis (condições etc.) são marcados depois pelo principia-termos.js.
  const realce = esc;

  /* ---------- Texto já separado em linhas no Core (acúmulos, 31/12/2026) ----------
     Título em MAIÚSCULAS sozinho na linha (com observação entre parênteses, se houver); depois, linhas com "•":
       • gatilho: +1 ponto            → ganho, com o valor em destaque
       • +1 quando…                   → idem (o valor vem na frente)
       • 2 pontos: efeito             → quadro com a quantidade à esquerda
       • 6 — Nome: efeito             → idem, com o nome do gasto
     Linha sem "•": parágrafo; depois de uma lista, vira nota (limites, quando some). */
  const LINHA_TITULO = /^([A-ZÁÉÍÓÚÂÊÔÃÕÇÀ][A-ZÁÉÍÓÚÂÊÔÃÕÇÀ ]{3,})(?:\s*\((.+)\))?$/;
  const LINHA_QUANTO = /^((?:\d+|Cada)(?: [^:(—]+?)?)(?:\s*\(([^)]*)\))?(?:\s+—\s+([^:]+))?:\s+(.+)$/;
  const LINHA_VALOR_FIM = /^(.+):\s*(\+\d+ [^.:]{2,40})\.?$/;
  const LINHA_VALOR_INICIO = /^(\+\d+)( adicional)?\s+(.+)$/;
  const separar = texto => String(texto || '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  const emLinhas = texto => separar(texto).some(l => LINHA_TITULO.test(l));

  function formatarLinhas(texto) {
    const out = [];
    let grupo = null, depoisDaLista = false;
    const fechar = () => { if (grupo) out.push(grupo.tipo === 'regras' ? `<div class="fx-regras">${grupo.li.join('')}</div>` : `<ul class="fx-${grupo.tipo}">${grupo.li.join('')}</ul>`); grupo = null; };
    const por = (tipo, html) => { if (grupo?.tipo !== tipo) { fechar(); grupo = { tipo, li: [] }; } grupo.li.push(html); };
    const nota = t => (t ? `<small class="fx-nota">${esc(maiuscula(t))}</small>` : '');
    for (const l of separar(texto)) {
      const mt = l.match(LINHA_TITULO);
      if (mt) {
        fechar(); depoisDaLista = false;
        out.push(`<h4 class="fx-h">${esc(mt[1].trim())}</h4>${mt[2] ? `<p class="fx-h-nota">${esc(maiuscula(mt[2]))}.</p>` : ''}`);
        continue;
      }
      const mb = l.match(/^[•–]\s*(.+)$/);
      if (!mb) {
        if (depoisDaLista) por('regras', `<p>${realce(l)}</p>`);
        else { fechar(); out.push(`<p>${realce(l)}</p>`); }
        continue;
      }
      depoisDaLista = true;
      // "(Victoria) …": de qual prole é a linha.
      const mp = mb[1].match(/^\(([^)]+)\)\s+(.+)$/), de = mp ? mp[1] : '', x = mp ? mp[2] : mb[1];
      const q = x.match(LINHA_QUANTO);
      if (q) {
        const rotulo = q[1].replace(/^(\d+)(?=$| ou mais$)/, (_, n) => `${n} ${n === '1' ? 'ponto' : 'pontos'}`);
        por('itens', `<li><b class="fx-rot">${esc(rotulo)}</b><span class="fx-txt">${nota(q[2])}${q[3] ? `<b>${esc(q[3])}.</b> ` : ''}${realce(maiuscula(q[4]))}</span></li>`);
        continue;
      }
      const f = x.match(LINHA_VALOR_FIM), i = f ? null : x.match(LINHA_VALOR_INICIO);
      if (f || i) {
        const valor = f ? f[2] : `${i[1]} ${i[1] === '+1' ? 'ponto' : 'pontos'}${i[2] || ''}`;
        por('ganhos', `<li><span>${nota(de)}${realce(maiuscula(f ? f[1] : i[3].replace(/^([^.]*)\.$/, '$1')))}</span><b class="fx-valor">${esc(valor)}</b></li>`);
        continue;
      }
      por('itens', `<li class="fx-so"><span class="fx-txt">${nota(de)}${realce(maiuscula(x))}</span></li>`);
    }
    fechar();
    return `<div class="fx">${out.join('')}</div>`;
  }
  // Mesmo texto numa frase só, sem títulos nem marcadores (resumo na carta e nas listas de escolha).
  const corrido = texto => (emLinhas(texto) ? separar(texto).filter(l => !LINHA_TITULO.test(l)).map(l => l.replace(/^[•–]\s*/, '')).join(' ') : String(texto || ''));

  function formatar(texto) {
    if (emLinhas(texto)) return formatarLinhas(texto);
    const nos = analisar(texto);
    // Texto curto e sem estrutura: devolve o parágrafo como sempre foi.
    if (!nos.some(n => n.t !== 'p')) return nos.map(n => `<p>${realce(n.texto)}</p>`).join('');
    const out = [];
    let lista = null, ganhos = null, avisos = null, regras = null, rotulos = null;
    const fecharTudo = () => {
      if (lista) { out.push(`<ul class="fx-itens">${lista.join('')}</ul>`); lista = null; rotulos = null; }
      if (ganhos) { out.push(`<ul class="fx-ganhos">${ganhos.join('')}</ul>`); ganhos = null; }
      if (avisos) { out.push(`<ul class="fx-avisos">${avisos.join('')}</ul>`); avisos = null; }
      if (regras) { out.push(`<div class="fx-regras">${regras.join('')}</div>`); regras = null; }
    };
    for (const n of nos) {
      if (n.t === 'item') {
        // Rótulo repetido (ex.: as três versões da Bomba Alquímica) abre um grupo novo.
        if (lista && rotulos.has(n.rotulo)) fecharTudo();
        if (!lista) { fecharTudo(); lista = []; rotulos = new Set(); }
        rotulos.add(n.rotulo);
        const sub = n.sub.map(s => `<span class="fx-sub"><b>${esc(s.rotulo)}:</b> ${realce(s.texto)}</span>`).join('');
        lista.push(`<li><b class="fx-rot">${esc(n.rotulo)}</b><span class="fx-txt">${realce(maiuscula(n.texto))}${sub}</span></li>`);
        continue;
      }
      if (n.t === 'ganho') {
        if (!ganhos) { fecharTudo(); ganhos = []; }
        ganhos.push(`<li><span>${realce(n.texto)}</span><b class="fx-valor">${esc(n.valor.replace(/^-/, '−'))}</b></li>`);
        continue;
      }
      if (n.t === 'aviso') {
        if (!avisos) { fecharTudo(); avisos = []; }
        avisos.push(`<li>${realce(n.texto)}</li>`);
        continue;
      }
      if (n.t === 'regra') {
        // Regras seguidas ficam juntas, no lugar onde aparecem no texto.
        if (!regras) { fecharTudo(); regras = []; }
        regras.push(`<p>${realce(n.texto)}</p>`);
        continue;
      }
      fecharTudo();
      if (n.t === 'h') out.push(`<h4 class="fx-h">${esc(n.texto)}</h4>`);
      else out.push(`<p>${realce(n.texto)}</p>`);
    }
    fecharTudo();
    return `<div class="fx">${out.join('')}</div>`;
  }

  window.FichaTexto = { formatar, analisar, frases, emLinhas, corrido };
})();
