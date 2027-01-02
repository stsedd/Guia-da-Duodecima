/* Principia · camada antecipada
   Carregada ANTES do motor do Guia (app-v24.js) para que ele funcione dentro da janela:
   - a rolagem da página passa a ser a rolagem da janela do arquivo (#osScroller);
   - mudanças de histórico (pushState/replaceState) viram um evento que a interface escuta.
   Nenhum arquivo do motor é alterado. */
(function(){
  'use strict';
  var doc=document.documentElement;
  var P=window.PRINCIPIA=window.PRINCIPIA||{};
  P.initialHash=location.hash||'';
  /* Documento inerte (11/12/2026): as camadas do Guia leem e reescrevem o HTML das páginas em <div>s
     fora da tela. Num <div> do documento de verdade, cada <img> começa a baixar na hora (3,6 MB de
     mapas e artes de páginas fechadas na abertura do celular). Neste documento nada é baixado; as
     imagens só carregam quando a página aparece de fato. */
  try{window.__duoInerte=document.implementation.createHTMLDocument('');}catch(e){}
  /* Noctes Romanae virou guia (02/01/2027): os links da janela antiga (?abrir=noctes&estudo=…) abrem a aba. */
  try{
    var q=new URLSearchParams(location.search);
    if(q.get('abrir')==='noctes'&&!location.hash){
      var e=(q.get('estudo')||'').replace(/[^a-z0-9-]/g,'');
      P.initialHash='#page:noctes'+(e?':'+e:'');
      history.replaceState(history.state,'',location.pathname+P.initialHash);
    }
  }catch(e){}
  /* Login que volta com a sessão no endereço (#access_token=…, usado no login pelo app do Discord):
     o motor do Guia troca qualquer endereço desconhecido por #page:sistema assim que carrega, antes
     de o cliente das contas existir. Guarda aqui e limpa o endereço; principia-online.js usa depois. */
  if(/(^#|&)(access_token|error_description)=/.test(location.hash)){
    P.retornoLogin=location.hash.slice(1);
    P.initialHash='';
    try{history.replaceState(history.state,'',location.pathname+location.search);}catch(e){}
  }
  P.bootStartedAt=(window.performance&&performance.now)?performance.now():0;

  var scroller=document.getElementById('osScroller');
  P.scroller=scroller;

  /* ---------- Rolagem: window → janela do arquivo ---------- */
  if(scroller){
    var nativeScrollTo=window.scrollTo.bind(window);
    var nativeScrollBy=window.scrollBy?window.scrollBy.bind(window):null;
    var toOpts=function(x,y){
      if(x&&typeof x==='object')return x;
      return {left:+x||0,top:+y||0};
    };
    window.scrollTo=window.scroll=function(x,y){
      if(!scroller.isConnected)return nativeScrollTo(x,y);
      var o=toOpts(x,y);
      try{scroller.scrollTo(o);}catch(_){scroller.scrollTop=o.top||0;}
    };
    window.scrollBy=function(x,y){
      if(!scroller.isConnected)return nativeScrollBy&&nativeScrollBy(x,y);
      var o=toOpts(x,y);
      try{scroller.scrollBy(o);}catch(_){scroller.scrollTop+=(o.top||0);}
    };
    var getY=function(){return scroller.scrollTop;};
    var getX=function(){return scroller.scrollLeft;};
    try{
      Object.defineProperty(window,'scrollY',{configurable:true,get:getY});
      Object.defineProperty(window,'pageYOffset',{configurable:true,get:getY});
      Object.defineProperty(window,'scrollX',{configurable:true,get:getX});
      Object.defineProperty(window,'pageXOffset',{configurable:true,get:getX});
    }catch(err){console.warn('[Principia] Não foi possível redirecionar scrollY.',err);}
    // O motor escuta "scroll" na janela: repassamos a rolagem do arquivo.
    scroller.addEventListener('scroll',function(){
      window.dispatchEvent(new Event('scroll'));
    },{passive:true});
  }

  /* ---------- Histórico → evento "principia:route" ---------- */
  ['pushState','replaceState'].forEach(function(fn){
    var original=history[fn];
    if(typeof original!=='function')return;
    history[fn]=function(state,title,url){
      var result=original.apply(this,arguments);
      try{window.dispatchEvent(new CustomEvent('principia:route',{detail:{type:fn,url:url}}));}catch(_){}
      return result;
    };
  });

  /* ---------- Índice de busca sempre atual ----------
     O motor guarda a lista de busca que existe quando ele carrega; as camadas seguintes trocam
     window.GUIA_SEARCH por listas novas, e o motor continuava pesquisando na primeira (por isso a
     busca mostrava textos antigos). Aqui a primeira lista é atualizada no lugar a cada troca. */
  var searchRef=null;
  /* O índice é caro (relê o Guia inteiro) e cada camada refazia o seu durante a abertura. Agora elas só
     deixam a receita (GUIA_BUSCA_DEPOIS); a conta é feita uma vez, com o navegador ocioso ou na hora em
     que alguém pesquisar. Uma receita completa substitui as anteriores; a parcial parte do que já existe. */
  var receitas=[],semKits=false,ocioso=0;
  function emDia(){
    if(receitas.length){var r=receitas;receitas=[];for(var i=0;i<r.length;i++){try{window.GUIA_SEARCH=r[i]();}catch(e){console.warn('[Guia] Falha ao montar o índice de busca.',e);}}}
    if(semKits){semKits=false;comKits(searchRef);}
  }
  function quandoOcioso(fn,ms){if(window.requestIdleCallback)requestIdleCallback(fn,{timeout:ms});else setTimeout(function(){fn(null);},200);}
  function aquecer(){
    clearTimeout(ocioso);
    ocioso=setTimeout(function passo(){
      quandoOcioso(function(d){
        var K=window.KitsArvore;
        if(K&&K.aquecer&&!K.aquecer(d)){passo();return;}
        emDia();
      },4000);
    },3500);
  }
  window.GUIA_BUSCA_DEPOIS=function(fn,completa){receitas=completa?[fn]:receitas.filter(function(x){return x!==fn;}).concat(fn);aquecer();};
  /* Cartas dos kits: a página Deuses só monta o kit do deus aberto (kits-arvore.js), então as
     habilidades entram no índice a partir dos dados, sem duplicar as que já estiverem lá. */
  function comKits(arr){
    try{
      var K=window.KitsArvore;if(!Array.isArray(arr)||!K||!K.indice)return;
      var extra=K.indice();if(!extra.length)return;
      var tem={};for(var i=0;i<arr.length;i++)if(arr[i]&&arr[i].page==='deuses')tem[arr[i].anchor]=1;
      for(var j=0;j<extra.length;j++)if(!tem[extra[j].anchor])arr.push(extra[j]);
    }catch(e){}
  }
  try{
    Object.defineProperty(window,'GUIA_SEARCH',{configurable:true,enumerable:true,
      get:function(){emDia();return searchRef;},
      set:function(v){
        if(!Array.isArray(v)||!Array.isArray(searchRef)){searchRef=v;semKits=true;return;}
        if(v===searchRef){semKits=true;return;}
        var copy=v.slice();
        searchRef.length=0;
        for(var i=0;i<copy.length;i++)searchRef.push(copy[i]);
        semKits=true;
      }
    });
  }catch(err){console.warn('[Guia] Não foi possível acompanhar o índice de busca.',err);}

  doc.classList.add('os-html');
})();
