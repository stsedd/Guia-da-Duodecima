/* ==========================================================================
   GUIA DA DUODÉCIMA · Aviso de versão nova (21/12/2026, refeito às 21h)

   O Guia funciona como um desktop: a pessoa abre e fecha janelas sem recarregar a página, então
   uma atualização publicada não chega a quem já estava com ele aberto. Este arquivo confere de
   tempos em tempos (e sempre que a aba volta a ficar visível) se os arquivos do site mudaram e,
   se mudaram, mostra um aviso com "Atualizar agora". Não recarrega sozinho, para ninguém perder
   um texto pela metade.

   Como compara (correção do aviso que aparecia sempre):
   - A página aberta é lida só depois de carregada inteira (DOMContentLoaded). Antes, era lida no
     meio do carregamento, faltavam os arquivos de baixo e a comparação nunca batia.
   - Só entram arquivos que estão nas duas páginas com versão diferente, ou arquivos novos na
     publicada. Um arquivo que a página aberta tem a mais não conta.
   - Depois de "Atualizar agora", se a página nova ainda vier igual à antiga (o servidor ainda não
     terminou de publicar), o aviso daquela mesma versão não volta: espera a próxima.
   ========================================================================== */
(() => {
  'use strict';
  const INTERVALO = 5 * 60 * 1000;
  const CHAVE = 'guia_atualizar_tentou';
  const RE = /(?:src|href)="([^"?#:]+\.(?:js|css))\?v=([0-9a-f]{8})"/g;
  const versoes = html => { const m = new Map(); for (const x of html.matchAll(RE)) m.set(x[1], x[2]); return m; };
  const assinatura = mapa => [...mapa].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => k + '=' + v).join('|');
  let atual = null, avisado = false, ultima = 0;

  const lerTentativa = () => { try { return sessionStorage.getItem(CHAVE) || ''; } catch { return ''; } };
  const gravarTentativa = v => { try { v ? sessionStorage.setItem(CHAVE, v) : sessionStorage.removeItem(CHAVE); } catch {} };

  function mudou(publicada) {
    for (const [arq, v] of publicada) {
      const aqui = atual.get(arq);
      if (aqui !== v) return true;   // arquivo novo ou com outra versão
    }
    return false;
  }

  async function conferir() {
    if (!atual || avisado || document.hidden || Date.now() - ultima < 60000) return;
    ultima = Date.now();
    try {
      const url = new URL(location.pathname.endsWith('/') ? location.pathname + 'principia.html' : location.pathname, location.origin);
      url.searchParams.set('_', Date.now());
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) return;
      const publicada = versoes(await r.text());
      if (publicada.size < 10) return;   // resposta estranha (erro, página de manutenção): ignora
      if (!mudou(publicada)) { gravarTentativa(''); return; }
      const alvo = assinatura(publicada);
      if (lerTentativa() === alvo) return;   // já recarregou para esta versão e o servidor ainda não entregou: não insiste
      avisar(alvo);
    } catch {}
  }

  function avisar(alvo) {
    avisado = true;
    document.querySelector('.os-atualizar')?.remove();
    const caixa = document.createElement('div');
    caixa.className = 'os-atualizar';
    caixa.setAttribute('role', 'status');
    caixa.innerHTML = '<span><b>O Guia foi atualizado.</b> Recarregue para ver as novidades.</span><button type="button" class="os-btn os-btn--primary">Atualizar agora</button><button type="button" class="os-atualizar-x" aria-label="Agora não" title="Agora não">×</button>';
    caixa.querySelector('.os-btn').addEventListener('click', () => {
      gravarTentativa(alvo);
      const u = new URL(location.href);
      u.searchParams.set('v', Date.now().toString(36));   // endereço novo: o navegador não usa a cópia guardada
      location.replace(u.toString());
    });
    caixa.querySelector('.os-atualizar-x').addEventListener('click', () => { caixa.remove(); setTimeout(() => { avisado = false; }, 60 * 60 * 1000); });
    document.body.appendChild(caixa);
  }

  function comecar() {
    atual = versoes(document.documentElement.outerHTML);
    if (atual.size < 10) return;
    // Tira do endereço o "?v=" que o botão pôs, para o link continuar limpo (o #página fica).
    try {
      const u = new URL(location.href);
      if (/^[0-9a-z]{6,12}$/.test(u.searchParams.get('v') || '') && lerTentativa()) { u.searchParams.delete('v'); history.replaceState(history.state, '', u.toString()); }
    } catch {}
    setTimeout(conferir, 30000);
    setInterval(conferir, INTERVALO);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', comecar, { once: true });
  else comecar();
  window.GUIA_ATUALIZAR = { conferir: () => { ultima = 0; return conferir(); }, versoes: () => atual };
})();
