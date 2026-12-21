// Carrega a página do Guia com TODOS os arquivos locais vindos de um commit do ramo (via jsDelivr).
// Uso no navegador: defina window.__COMMIT antes.
(async () => {
  const base = `https://cdn.jsdelivr.net/gh/stsedd/Guia-da-Duodecima@${window.__COMMIT}/`;
  let h = await (await fetch(base + 'principia.html')).text();
  h = h.replace(/(href|src)="((?:principia\/)[^"]+\?v=\w+)"/g, (m, a, u) => `${a}="${base}${u}"`);
  h = h.replace('<head>', '<head><base href="https://stsedd.github.io/Guia-da-Duodecima/">');
  document.open(); document.write(h); document.close();
})();
