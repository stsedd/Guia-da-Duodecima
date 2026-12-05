(function installDomus(){
'use strict';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rebentos=[
  {id:'cerise-cassius',series:'I',label:'II COORTE · DOIS LEGADOS',image:'assets/rebentos/01-cerise-cassius.png',alt:'Quadro cerimonial de Cerise Mae Augustus e Cassius Caesar Augustus, com Wren, a raposa, diante de arcos romanos',shape:'wide',people:[
    {name:'Cerise M. Augustus',subtitle:'FILHA DE VÊNUS · EX-CENTURIÃ DA II COORTE · SENADORA',paragraphs:[
      'Filha de Vênus e Milo Bow, Cerise Mae Bow — mais tarde Augustus — tornou-se a primeira centuriã do Acampamento Júpiter desde a Guerra dos Oceanus. Sua história esteve ligada à reconstrução de uma geração de legionários, tanto pela liderança da Segunda Coorte quanto por sua capacidade de negociar onde as armas não bastavam. Participou de tratados e encontros diplomáticos que ajudaram Roma a manter relações com outros povos e poderes.',
      'Sua presença também foi decisiva em missões que marcaram a Legião. Participou da recuperação das áquilas divinas de Vênus e Arcus, da expedição à lendária Forja de Prometheus e dos acontecimentos que culminaram no enfrentamento do Régulo de Nazzano. Para além das campanhas, dedicou anos à boticária: suas fórmulas e receitas permaneceram como parte do conhecimento transmitido pelo laboratório romano.',
      'Sua raposa Wren tornou-se uma figura conhecida entre os legionários. Ao encerrar o serviço militar regular, Cerise não abandonou Roma: passou a contribuir para suas instituições como senadora e construiu sua vida ao lado de Cassius Caesar Augustus. Seu quadro recorda uma forma de serviço em que diplomacia, cuidado e coragem tiveram a mesma importância.'
    ]},
    {name:'Cassius C. Augustus',subtitle:'FILHO DE PHOBETOR · EX-CENTURIÃO DA II COORTE · PRAETOR',paragraphs:[
      'Cassius Caesar Augustus descende de uma das famílias patrícias que ajudaram a fundar Nova Roma. Filho de Phobetor e herdeiro de uma linhagem ligada a Metus e Marte, chegou sozinho à Legião e enfrentou duas harpias no primeiro combate. Com o passar dos anos, assumiu a Segunda Coorte após a saída de Cerise de seu comando e se tornou uma referência de trabalho e responsabilidade militar.',
      'Durante muito tempo, foi um dos poucos ferreiros ativos do acampamento. Armas e armaduras produzidas por suas mãos acompanharam inúmeros legionários, tornando a forja uma parte essencial da defesa romana. Na expedição à Forja de Prometheus, trabalhou o ouro imperial recuperado ainda em estado bruto, participando do processo que tornou possível utilizá-lo. Também recuperou sozinho, em pleno Sonhar, a áquila divina de Angerona — feito que lhe rendeu o título de Campeão de Angerona.',
      'Sua trajetória se estende dos domínios dos sonhos às instituições de Roma. Continua trabalhando para Phobetor no Sonhar, ajudou Cyrus a recuperar o busto de Summanus, participou dos acontecimentos ligados ao conclave de Vênus e do enfrentamento ao Régulo. Após a morte de seu avô em um atentado ao Senado, empenhou-se em investigar os responsáveis. Hoje integra a Praetoria, levando consigo a experiência conquistada como ferreiro, centurião e defensor da Legião.'
    ]}
  ]},
  {id:'celeste-caelus',series:'II',label:'V COORTE · FORÇA E DEVER',image:'assets/rebentos/02-celeste-caelus.png',alt:'Quadro cerimonial de Celeste Cavalcanti e Caelus Severus, sob o arco da Quinta Coorte',shape:'portrait',people:[
    {name:'Celeste Cavalcanti',subtitle:'FILHA DE BELLONA · EX-CENTURIÃ DA V COORTE · EXPLORATIO',paragraphs:[
      'Celeste Cavalcanti assumiu a liderança de uma Quinta Coorte cuja reputação havia sido abalada. Em vez de aceitar a desconfiança que recaía sobre seus legionários, trabalhou para devolver à unidade seu lugar de honra na Legião. Sua carreira foi marcada tanto pelo comando quanto pela disposição de estar na linha de frente dos confrontos que exigiam a presença de Roma.',
      'Esteve nas expedições de recuperação das áquilas divinas de Vênus e Fortuna, na jornada à Forja de Prometheus e nos esforços que levaram à derrota do Régulo. Sua trajetória também esteve ligada à Exploratio, onde o dever ultrapassava os limites conhecidos do acampamento. Foi durante seu serviço que recebeu de Bellona a profecia de que Nova Roma deveria retornar à Itália.',
      'A mudança de Roma não foi apenas uma transformação geográfica: para Celeste, representou a realização de um aviso recebido diretamente de sua mãe divina. Seu quadro preserva a história de uma centuriã que ajudou a reconstruir a confiança em sua coorte e que, mesmo diante de acontecimentos muito maiores do que ela, continuou escolhendo servir.'
    ]},
    {name:'Caelus Severus',subtitle:'FILHO DE JÚPITER · ANTIGO TAKESHI SAKAI · V COORTE',paragraphs:[
      'Antes de ser conhecido como Caelus Severus, chamava-se Takeshi Sakai. Seu percurso entre os romanos foi atravessado pelo peso de ser filho de Júpiter e pelas consequências de suas próprias decisões. Durante a recuperação da áquila de Justitia, desobedeceu uma determinação do pai divino, iniciando uma jornada de penitência, compromisso e devoção.',
      'Participou da recuperação da áquila de Fortuna e da expedição à Forja de Prometheus, além de enfrentar os perigos que cercaram a instalação da Legião em Nazzano. Uma de suas maiores provações aconteceu diante de Diocleciano e daquele que era chamado de Aquele que Devorou o Céu. Ao derrotar a criatura, libertou a tempestade de Júpiter que permanecia aprisionada.',
      'Mais do que uma história de vitórias, sua trajetória passou pelo reconhecimento dos próprios erros e pela escolha de enfrentá-los. O quadro de Caelus, ao lado do de Celeste, recorda dois percursos diferentes de responsabilidade perante Roma: um construído pelo comando, outro pela penitência, ambos ligados ao futuro da Legião.'
    ]}
  ]},
  // Quadros individuais (pedido da Staff, 05/12/2026): a página tem sempre duas colunas, com o
  // quadro e a biografia de cada rebento na sua. Giovanni fica ao lado de Cyrus, que o adotou.
  // Um quadro sozinho ocupa a coluna da esquerda e guarda a da direita para o próximo.
  {id:'cyrus-giovanni',series:'IV',label:'I E II COORTES · PAI E FILHO',shape:'frames',people:[
    {name:'Cyrus Aurelius',image:'assets/rebentos/03-cyrus.png',alt:'Quadro cerimonial de Cyrus Torres Aurelius, filho de Summanus, sob um arco da Segunda Coorte',subtitle:'FILHO DE SUMMANUS · EX-CENTURIÃO DA II COORTE · PRAETOR',paragraphs:[
      'Nascido no Chile, Cyrus Torres Aurelius chegou à Legião ao lado de Cerise e Cenric. Discrição, infiltração e capacidade de agir sem chamar atenção tornaram-se marcas de sua passagem pela Segunda Coorte. Participou das expedições em busca das áquilas divinas de Vênus e Justitia e foi reclamado por Summanus durante a segunda dessas jornadas, estabelecendo um vínculo decisivo com o deus dos trovões noturnos.',
      'Ao lado de Cassius, recuperou a cabeça perdida da estátua de Summanus, devolvendo ao culto de seu pai uma parte importante de sua memória. Também se infiltrou entre vampiros para auxiliar negociações diplomáticas, participou da expedição à Forja de Prometheus e esteve entre os legionários que enfrentaram o Régulo de Nazzano. Suas contribuições não se resumiram à força em batalha: envolveram paciência, estratégia e capacidade de reconhecer o momento certo de agir.',
      'Com o tempo, Cyrus deixou de ser apenas um nome ligado às missões da Segunda Coorte e passou a integrar a liderança da própria Roma. Atualmente faz parte da Praetoria. Seu quadro na Domus Memoriae preserva a caminhada entre a chegada ao acampamento e as responsabilidades de governo, lembrando que a honra de um legionário também pode ser construída em silêncio.'
    ]},
    {name:'Giovanni T. Aurelius',image:'assets/rebentos/05-giovanni.webp',alt:'Quadro cerimonial de Giovanni T. Aurelius, filho de Júpiter, com Mina, sua companheira grifo, no ombro, sob um arco da Primeira Coorte',subtitle:'FILHO DE IUPPITER LUCETIUS · I COORTE · ADOTADO POR CYRUS AURELIUS',paragraphs:[
      'Filho de Iuppiter Lucetius, descendente da família Carbone e, posteriormente, adotado pelo pretor Cyrus Torres Aurelius, Giovanni chegou à Legião ao lado de Hassan, após enfrentarem um ganso de três cabeças. Sua trajetória em Nova Roma foi precedida por um augúrio que lhe anunciava um futuro promissor, o qual se concretizou ao longo de seu serviço à Primeira Coorte, contribuindo para a restauração de seu prestígio e auxiliando na recepção e formação de novos legionários.',
      'Dentre suas expedições, participou das investigações acerca da corrupção do pântano e de uma incursão em uma floresta assolada por distúrbios mágicos, da qual retornou acompanhado de Mina, sua companheira grifo. Liderou uma das missões que possibilitaram a transferência de Nova Roma, eliminando as ameaças encontradas e fortalecendo os laços entre a Legião e os elfos. Em uma provação destinada a honrar seu pai divino, recuperou uma espada mitológica cujas propriedades permitiram restituir a energia de numerosos legionários então acometidos por uma condição debilitante.',
      'Sua última expedição o conduziu novamente ao pântano, onde enfrentou Morcan Glass, o Rei Afogado. Priorizando a sobrevivência de suas companheiras, tornou-se alvo do inimigo e sucumbiu aos ferimentos recebidos em combate. Em seu derradeiro ato, desencadeou uma explosão de raios e luz, garantindo às suas aliadas a vantagem necessária para prosseguirem na batalha e assegurando sua sobrevivência. Consagrado Rebento de Nova Roma, Giovanni encerrou sua trajetória em serviço à Legião, deixando como legado o próprio cumprimento do futuro que outrora lhe fora anunciado.'
    ]}
  ]},
  {id:'artie-hassan',series:'V',label:'II COORTE · VESTA E VICTORIA',shape:'frames',people:[
    {name:'Artie M. Jaikieow',image:'assets/rebentos/06-artie.webp',alt:'Quadro cerimonial de Artie M. Jaikieow, filha de Vesta, de véu branco e com uma fruta na mão, sob um arco da Segunda Coorte',subtitle:'FILHA DE VESTA · PONTIFEX DE NOVA ROMA · II COORTE',paragraphs:[
      'Filha de Vesta e Pontifex de Nova Roma, Artie demonstrou sua devoção ao próximo antes mesmo de ingressar oficialmente na Legião. Embora possuísse as capacidades necessárias para concluir seu treinamento junto de Lupa em apenas um mês, permaneceu durante quatro, dedicando-se voluntariamente ao auxílio dos probátios que ainda não estavam preparados para partir. Em sua chegada, auxiliou os guardas no combate contra três minotauros que ameaçavam a passagem pelo túnel.',
      'Participou das investigações acerca da presença celta no pântano, enfrentando hordas de esqueletos submetidos à influência da corrupção local. Em outra expedição, destinada à recuperação de uma lança corrompida, atravessou uma torre purificando as almas que ali permaneciam aprisionadas, resistindo à corrupção e auxiliando no combate às criaturas que ocupavam o lugar. Após retornar de sua licença, acompanhou novos probátios na purificação das águas destinadas ao novo espaço de Lupa e contribuiu para a preparação do território que abrigaria o busto de Terminus, defendendo-o das ameaças atraídas pela queda de sua barreira protetora.',
      'Sua última expedição a conduziu novamente ao pântano, ao lado de antigos companheiros, para pôr fim à ameaça de Morcan Glass. Apesar da perda de um de seus aliados, contribuiu para a derrota definitiva do Rei Afogado e de suas criaturas, retornando com o gládio do inimigo, preservado em memória dos feitos de sua coorte. Consagrada Rebento de Nova Roma, Artie honrou os preceitos de sua mãe divina por meio da solicitude, da preservação da vida e do cuidado com aqueles que encontraram na Legião um novo lar.'
    ]},
    {name:'Simran Hassan',image:'assets/rebentos/07-hassan.webp',alt:'Quadro cerimonial de Simran Hassan, filha de Victoria, com asas abertas e uma espada luminosa, sob um arco da Segunda Coorte',subtitle:'FILHA DE VICTORIA · AQUILÍFERA DA LEGIÃO · II COORTE',paragraphs:[
      'Filha de Victoria e aquilífera da Legião, Hassan distinguiu-se desde sua chegada por sua aptidão para o combate, sua resiliência e sua incessante busca pelo reconhecimento de suas capacidades. Embora inicialmente marcada pelo orgulho e pela competitividade exacerbada, demonstrou seu valor ainda nas primeiras expedições, sustentando seus companheiros em circunstâncias adversas e sendo reclamada por sua mãe divina durante uma dessas missões.',
      'Ao longo de sua trajetória, aprendeu a reconhecer na proteção de seus semelhantes uma finalidade para suas habilidades. Em uma expedição à ilha onde fora criado Diego, filho de Letum, enfrentou as ameaças que assolavam o local e contribuiu diretamente para a derrota daquele que havia sido o pai adotivo do legionário. Sua determinação foi fundamental para preservar a vida do companheiro e libertá-lo do fardo que carregava desde sua infância. A experiência marcou uma transformação em sua compreensão da força, da vitória e das responsabilidades que acompanhavam seus talentos.',
      'Sua trajetória como legionária culminou no confronto contra Morcan Glass, o Rei Afogado, ocasião em que suas habilidades marciais e sua perseverança contribuíram para a derrota do inimigo. Consagrada Rebento de Nova Roma, Hassan deixou como legado não apenas sua excelência em combate, mas também a transformação de uma ambição outrora individual em uma força capaz de servir àqueles que lutavam ao seu lado, perpetuando-se na máxima Non omnis moriar.'
    ]}
  ]},
  {id:'cassiopeia',series:'VI',label:'II COORTE · VULCANUS E PHANTASUS',shape:'frames',people:[
    {name:'Cassiopéia D. Brutus',image:'assets/rebentos/08-cassiopeia.webp',alt:'Quadro cerimonial de Cassiopéia D. Brutus, filha de Vulcanus e tocada por Phantasus, retratada de cabeça para baixo entre sombras de criaturas, sob um arco da Segunda Coorte',subtitle:'FILHA DE VULCANUS · TOCADA POR PHANTASUS · EX-CENTURIÃ DA II COORTE',paragraphs:[
      'Filha de Vulcanus e Phantasus, antiga centuriã da Segunda Coorte, ferreira da Legião e arquiteta do Sonhar, Cassiopéia distinguiu-se pela inventividade e pela capacidade de solucionar problemas de natureza mágica e material. Desde sua chegada, quando auxiliou na eliminação de duas górgonas, demonstrou suas aptidões em combate e na confecção de equipamentos. Consolidou sua presença na Forja da Legião, fornecendo armas e armaduras em circunstâncias emergenciais e idealizando uma campanha de troca de minérios por descontos, tornando equipamentos de qualidade mais acessíveis aos novos legionários.',
      'Participou do combate contra um dragão acometido pela corrupção do pântano, auxiliando na contenção das hordas de esqueletos e no enfrentamento da criatura. Dedicou-se, igualmente, ao estudo dos minerais corrompidos, das águas e dos musgos submetidos à influência de Morcan Glass. Paralelamente, foi submetida a sucessivas provações por Phantasus, nas quais exercitou suas capacidades de raciocínio, criação e construção de espaços e criaturas pertencentes ao Sonhar.',
      'Durante a transferência de Nova Roma para Nazzano, foi responsável pela construção das instalações de geração de energia solar e da infraestrutura elétrica destinada ao abastecimento da cidade e da Legião. Auxiliou os magistas responsáveis pelo teletransporte coletivo e, posteriormente, liderou o desenvolvimento do bondinho de Nazzano, elaborando seus projetos e planejando a distribuição de suas estações.',
      'Sua consagração como Rebento ocorreu durante o confronto definitivo contra Morcan Glass, no qual sua inteligência foi reconhecida até mesmo por seus adversários. Por meio da conjuração de estruturas, invocações e posicionamentos estratégicos, contribuiu para a eliminação das forças inimigas e para a derrota do Rei Afogado. Seu legado permanece materializado nas construções de Nova Roma, nos equipamentos de seus legionários e nas soluções que possibilitaram o desenvolvimento da cidade que ajudou a erguer.'
    ]}
  ]}
];
// A quarta homenagem compartilha o mesmo padrão dos quadros anteriores.
// Jasmine ocupa a metade esquerda da obra; Blume, a metade direita.
const jointHistory=window.DUODECIMA_TRAJETORIAS||{};
if(jointHistory.jasmine?.domusParagraphs?.length&&jointHistory.blume?.domusParagraphs?.length){
  rebentos.unshift({
    id:'jasmine-blume',series:'I',label:'II E IV COORTES · PRAETORIA',
    image:'assets/rebentos/04-jasmine-blume.webp',
    alt:'Quadro cerimonial de Jasmine Imperione à esquerda e Blume Becker Boudreaux à direita, diante de arcos romanos adornados com crânios',
    shape:'wide',
    people:[
      {name:'Jasmine Imperione',subtitle:'FILHA DE AQUILON · ESCOLHIDA DE ALMA · EX-PRAETORA',paragraphs:jointHistory.jasmine.domusParagraphs},
      {name:'Blume Becker Boudreaux',subtitle:'FILHA DE VÊNUS · ABENÇOADA POR LAETITIA · EX-PRAETORA',paragraphs:jointHistory.blume.domusParagraphs}
    ]
  });
}
// A numeração acompanha a ordem de exibição dos quadros.
const romano=n=>[[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']].reduce((s,[v,r])=>{while(n>=v){s+=r;n-=v}return s},'');
rebentos.forEach((entry,index)=>{entry.series=romano(index+1)});
const artwork=(image,alt)=>`<figure class="domus-artwork"><img src="${image}" alt="${esc(alt)}" loading="lazy" decoding="async"></figure>`;
const biography=person=>`<article class="domus-biography"><small>${esc(person.subtitle)}</small><h3>${esc(person.name)}</h3>${person.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}</article>`;
// Obra única (dupla na mesma arte) ou um quadro por pessoa, cada um na sua coluna.
const body=entry=>entry.image
  ?`${artwork(entry.image,entry.alt)}
  <div class="domus-biographies">${entry.people.map(biography).join('')}</div>`
  :`<div class="domus-frames${entry.people.length===1?' domus-frames--single':''}">${entry.people.map(person=>`<div class="domus-frame">${artwork(person.image,person.alt)}${biography(person)}</div>`).join('')}</div>`;
const card=entry=>`<section class="section searchable domus-rebento domus-rebento--${entry.shape}" id="rebento-${entry.id}" data-title="${esc(entry.people.map(p=>p.name).join(' e '))}">
  <div class="domus-rebento-heading"><span class="domus-rebento-number">${entry.series}</span><div><small>${esc(entry.label)}</small><h2>${esc(entry.people.map(p=>p.name).join(' & '))}</h2></div></div>
  ${body(entry)}
</section>`;
const NUM=['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','catorze','quinze','dezesseis','dezessete','dezoito','dezenove','vinte'];
const extenso=(n,fem)=>{let w=NUM[n]||String(n);if(fem)w=w.replace(/^um$/,'uma').replace(/^dois$/,'duas');return w};
const totalQuadros=rebentos.reduce((n,e)=>n+(e.image?1:e.people.length),0);
const totalPessoas=rebentos.reduce((n,e)=>n+e.people.length,0);
const resumo=`${extenso(totalQuadros).replace(/^./,c=>c.toUpperCase())} ${totalQuadros===1?'quadro':'quadros'}, ${extenso(totalPessoas,true)} ${totalPessoas===1?'trajetória':'trajetórias'}.`;
const html=`<section class="section searchable domus-intro" id="domus-memoriae" data-title="Domus Memoriae">
  <div class="section-head"><div><small>ROMA · MEMÓRIA · HONRA</small><h2>Domus Memoriae</h2></div><span>MEMORIA · HONOS</span></div>
  <div class="domus-intro-copy"><div><p class="domus-opening">Nem toda história de Roma termina quando um legionário deixa de lutar.</p><p>A <strong>Domus Memoriae</strong> preserva os quadros daqueles que conquistaram o <strong>descanso em honra</strong>, os rebentos de Roma. Não se trata necessariamente de morte ou esquecimento. É o reconhecimento de trajetórias que transformaram a Legião e que continuam a fazer parte de sua história, mesmo quando seus protagonistas assumem outros caminhos e responsabilidades.</p><p>Os retratos recordam os feitos, os vínculos e as decisões de quem ajudou a proteger, construir e devolver Roma à Itália. Cada homenagem pertence à memória coletiva do acampamento.</p></div><aside class="domus-intro-aside"><small>HONRARIAS DA LEGIO XII</small><strong>${resumo}</strong><p>As obras reúnem a primeira leva de rebentos, a homenagem às antigas pretoras que ajudaram a conduzir Roma até a Itália e os legionários que enfrentaram Morcan Glass, o Rei Afogado, no confronto final do pântano.</p></aside></div>
</section>${rebentos.map(card).join('')}`;
if(!window.GUIA_CONTENT)window.GUIA_CONTENT={};
window.GUIA_CONTENT.domus={title:'Domus Memoriae',html};
if(Array.isArray(window.GUIA_SEARCH)&&!window.GUIA_SEARCH.some(x=>x.page==='domus')){
  window.GUIA_SEARCH.push({page:'domus',anchor:'domus-memoriae',title:'Domus Memoriae · Rebentos de Roma',text:'memória honra descanso em honra rebentos '+rebentos.flatMap(e=>e.people.map(p=>p.name)).join(' ')});
  rebentos.forEach(entry=>window.GUIA_SEARCH.push({page:'domus',anchor:'rebento-'+entry.id,title:entry.people.map(p=>p.name).join(' e '),text:entry.people.map(p=>p.subtitle+' '+p.paragraphs.join(' ')).join(' ')}));
}
})();
