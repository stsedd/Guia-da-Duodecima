/* Erratas do Crafting · 15/12/2026 e 30/12/2026
   As erratas ficam numa seção própria, logo depois do índice do Crafting, e valem para todos os sistemas
   de produção (Forja, Runas, Alquimia e o que vier depois), por cima do texto de cada um. O texto de cada
   sistema não é editado: quem lê a Forja continua vendo o teste original, e a errata diz o que muda. */
(() => {
  'use strict';
  const page = window.GUIA_CONTENT && window.GUIA_CONTENT.crafting;
  if (!page) return;
  const html = '<section class="section searchable craft-erratas" id="erratas-crafting" data-title="Erratas do Crafting Ofício proficiência forja runas alquimia">'
    + '<div class="section-head"><div><small>CRAFTING · ERRATAS</small><h2>Erratas</h2></div><span>VALE PARA TUDO</span></div>'
    + '<article class="paper-card feature">'
    + '<p>As erratas abaixo valem para <strong>todos os sistemas de produção</strong> desta aba e passam por cima do que estiver escrito em cada um deles.</p>'
    + '</article>'
    + '<article class="paper-card craft-errata">'
    + '<span class="label">30/12/2026</span>'
    + '<h3>Armas, armaduras e escudos não têm mais resistência</h3>'
    + '<p>A <strong>resistência contra quebra</strong> saiu do sistema: ela dava muito trabalho para calcular e pouco retorno na mesa. Nenhuma peça perde pontos com um 1 natural ou um crítico sofrido, nem quebra por desgaste, e o reparo automático de 20 denários no fim da missão deixa de existir.</p>'
    + '<p>Com isso, o <strong>+2 de resistência</strong> das obras de uma prole de Vulcano também sai. O que o material dá continua igual: bônus de ataque e dano nas armas, AT nas armaduras.</p>'
    + '<p class="micro">Resistências do personagem (Força, Fé e as demais) não mudam: a errata fala só dos equipamentos.</p>'
    + '</article>'
    + '<article class="paper-card craft-errata">'
    + '<span class="label">15/12/2026</span>'
    + '<h3>Ofício soma proficiência nas rolagens de produção</h3>'
    + '<p>Quem tem a perícia <strong>Ofício</strong> soma o seu <strong>bônus de proficiência (BP)</strong> em <strong>toda rolagem de produção</strong>: Forja, Runas, Alquimia e qualquer outra rolagem de crafting.</p>'
    + '<p><strong>Não é um teste de Ofício.</strong> A rolagem continua sendo a que cada sistema pede, com o atributo de sempre. Ter Ofício só libera somar o BP nela.</p>'
    + '<div class="formula">Forja → 1d20 + Força ou Constituição + BP</div>'
    + '<div class="formula">Runas → 1d20 + Inteligência ou Destreza + BP</div>'
    + '<div class="formula">Alquimia → 1d20 + Inteligência, Destreza ou Fé + BP</div>'
    + '<p class="micro">Sem a perícia Ofício, nada muda: a rolagem fica só com o atributo e os bônus que já valiam.</p>'
    + '<p><strong>Só o BP, uma vez.</strong> Expertise em Ofício <strong>não dobra</strong> esse bônus, nem qualquer outro efeito. Nas rolagens de produção, o BP entra sempre uma única vez.</p>'
    + '</article></section>';
  if (!page.html.includes('id="erratas-crafting"')) {
    // Logo depois do índice do Crafting (seção #crafting); se o índice mudar, vai para o fim da página.
    const fim = page.html.indexOf('</section>', page.html.indexOf('id="crafting"'));
    page.html = fim > -1
      ? page.html.slice(0, fim + 10) + '\n' + html + page.html.slice(fim + 10)
      : page.html + html;
  }
  window.GUIA_SEARCH = [...(window.GUIA_SEARCH || []).filter(x => !(x.page === 'crafting' && x.anchor === 'erratas-crafting')),
    { page: 'crafting', anchor: 'erratas-crafting', deity: null, title: 'Erratas do Crafting',
      text: 'Errata armas armaduras escudos sem resistência contra quebra durabilidade reparo Vulcano. Ofício bônus de proficiência BP rolagens de produção forja runas alquimia laboratório boticário não é teste de Ofício expertise não dobra' }];
})();
