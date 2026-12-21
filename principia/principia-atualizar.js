/* ==========================================================================
   GUIA DA DUODÉCIMA · Aviso de versão nova (21/12/2026)

   O Guia funciona como um desktop: a pessoa abre e fecha janelas sem recarregar a página, então
   uma atualização publicada não chega a quem já estava com ele aberto. Este arquivo confere de
   tempos em tempos (e sempre que a aba volta a ficar visível) se os arquivos do site mudaram,
   comparando os "?v=" da página aberta com os da página publicada. Se mudaram, mostra um aviso
   com o botão "Atualizar agora". Não recarrega sozinho, para ninguém perder um texto pela metade.
   ========================================================================== */
(() => {
  'use strict';
  const INTERVALO = 5 * 60 * 1000;
  const RE = /(?:src|href)="([^"?#:]+\.(?:js|css))\?v=([0-9a-f]{8})"/g;
  const assinatura = html => { const v = []; for (const m of html.matchAll(RE)) v.push(m[1] + '=' + m[2]); return v.sort().join('|'); };
  const atual = assinatura(document.documentElement.outerHTML);
  if (!atual) return;
  let avisado = false, ultima = 0;

  async function conferir() {
    if (avisado || document.hidden || Date.now() - ultima < 60000) return;
    ultima = Date.now();
    try {
      const url = new URL(location.pathname.endsWith('/') ? location.pathname + 'principia.html' : location.pathname, location.origin);
      url.searchParams.set('_', Date.now());
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) return;
      const publicada = assinatura(await r.text());
      if (publicada && publicada !== atual) avisar();
    } catch {}
  }

  function avisar() {
    avisado = true;
    const caixa = document.createElement('div');
    caixa.className = 'os-atualizar';
    caixa.setAttribute('role', 'status');
    caixa.innerHTML = '<span><b>O Guia foi atualizado.</b> Recarregue para ver as novidades.</span><button type="button" class="os-btn os-btn--primary">Atualizar agora</button><button type="button" class="os-atualizar-x" aria-label="Depois">×</button>';
    caixa.querySelector('.os-btn').addEventListener('click', () => {
      const u = new URL(location.href);
      u.searchParams.set('v', Date.now().toString(36));   // endereço novo: o navegador não usa a cópia guardada
      location.replace(u.toString());
    });
    caixa.querySelector('.os-atualizar-x').addEventListener('click', () => { caixa.remove(); setTimeout(() => { avisado = false; }, 30 * 60 * 1000); });
    document.body.appendChild(caixa);
  }

  setTimeout(conferir, 20000);
  setInterval(conferir, INTERVALO);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
  window.GUIA_ATUALIZAR = { conferir: () => { ultima = 0; return conferir(); } };
})();
