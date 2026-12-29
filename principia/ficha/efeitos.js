/* Catálogo dos efeitos recebidos. A estaca pertence à fonte do efeito. */
(() => {
  'use strict';
  const catalog = [
    {id:'inspiracao-divina', god:'febo', name:'Inspiração Divina', source:'Febo', rounds:[0,0,0],
      summary:t => ['1d4','1d6','1d8'][t] + ' disponível · 1 uso · até 10 min'},
    {id:'bencao-boa-hora', god:'fortuna', name:'Bênção da Boa Hora', source:'Fortuna', rounds:[2,3,3], conflict:'mau-agouro',
      summary:() => '+1d4 em ataques e resistências'},
    {id:'mau-agouro', god:'fortuna', name:'Mau Agouro', source:'Fortuna', rounds:[2,3,3], conflict:'bencao-boa-hora',
      summary:() => '−1d4 em ataques e resistências'},
    {id:'bencao-oceanica', god:'netuno', name:'Bênção Oceânica', source:'Netuno', rounds:[2,2,2],
      summary:t => '+' + (t ? 2 : 1) + ' Defesa e RD'},
    {id:'dedicacao-compartilhada', god:'aemulatio', name:'Dedicação Compartilhada', source:'Aemulatio', rounds:[1,1,2],
      summary:t => '+' + (t + 1) + ' em rolagens de d20'}
  ];
  const additions = [
  {
    "god": "netuno",
    "id": "escudo-oceanico",
    "name": "Escudo Oceânico",
    "source": "Netuno",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "Reação ao impacto · reduza 1d8 + Fé",
      "Reação ao impacto · reduza 2d8 + Fé",
      "Reação ao impacto · reduza 3d8 + Fé · espinhos em falha de DES"
    ]
  },
  {
    "god": "netuno",
    "id": "restauracao",
    "name": "Restauração Oceânica",
    "source": "Netuno",
    "rounds": [
      0,
      0,
      2
    ],
    "labels": [
      "Cura imediata · 1d6 + Fé",
      "Cura imediata · 2d6 + Fé",
      "Cura 3d8 + Fé · em água, +1d4 + Fé no início do turno"
    ]
  },
  {
    "god": "netuno",
    "id": "cataclismo",
    "name": "Cataclismo Oceânico",
    "source": "Netuno",
    "rounds": [
      2,
      2,
      2
    ],
    "labels": [
      "RD +2 enquanto estiver na área",
      "RD +4 enquanto estiver na área",
      "RD +4 na área · 1d8 + Fé de PV temporários ao receber"
    ]
  },
  {
    "god": "netuno",
    "id": "chamado-oceano",
    "name": "Chamado do Oceano",
    "source": "Netuno",
    "rounds": [
      0,
      2,
      2
    ],
    "labels": [
      "",
      "Águas profundas · +1d4 quando o inimigo afetado sofrer dano",
      "Águas profundas · +1d4 em ataques contra os inimigos afetados"
    ],
    "min": 1
  },
  {
    "god": "iuppiter",
    "id": "senhor-dia",
    "name": "Senhor do Dia",
    "source": "Júpiter",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "+1 em d20 · de dia sob luz natural",
      "+2 em d20 · de dia sob luz natural",
      "+3 em d20 · de dia sob luz natural"
    ],
    "self": true
  },
  {
    "god": "somnos",
    "id": "calma-sonhar",
    "name": "Calma do Sonhar",
    "source": "Somnus",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "",
      "",
      "+1 no próximo teste contra medo, raiva ou desespero"
    ],
    "min": 2
  },
  {
    "god": "somnos",
    "id": "a-lira",
    "name": "A Lira",
    "source": "Somnus",
    "rounds": [
      1,
      2,
      3
    ],
    "labels": [
      "Acalma medo, raiva ou pânico leve",
      "+1 contra manipulação emocional e medo · até 2 turnos",
      "Proteção contra estados emocionais extremos e distorções leves"
    ]
  },
  {
    "god": "somnos",
    "id": "dominio-sono-profundo",
    "name": "Domínio do Sono Profundo",
    "source": "Somnus",
    "rounds": [
      0,
      3,
      3
    ],
    "labels": [
      "",
      "Na área · cura 2d8 + Fé de HP ou sanidade · +2 contra medo e cansaço",
      "Na área · cura 3d8 + Fé de HP ou sanidade · +4 contra medo e cansaço"
    ],
    "min": 1
  },
  {
    "god": "ceres",
    "id": "exploradora-natural",
    "name": "Exploradora Natural",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "Viagem · grupo ignora terreno difícil natural e evita se perder"
    ],
    "fixed": true
  },
  {
    "god": "ceres",
    "id": "veu-natureza",
    "name": "Véu da Natureza",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      1
    ],
    "labels": [
      "",
      "",
      "Aliado tocado · invisibilidade e +3 Furtividade · encerre ao atacar ou se afastar"
    ],
    "min": 2
  },
  {
    "god": "ceres",
    "id": "companheiro-animal",
    "name": "Companheiro Animal",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "+2 na tarefa compatível em que o familiar auxiliar"
    ]
  },
  {
    "god": "ceres",
    "id": "murchar-florescer",
    "name": "Murchar e Florescer",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "Cura 1d8 + Fé · vegetação pode somar 1d4",
      "Cura total 2d8 + Fé · divide entre até 2 · vegetação pode somar 1d6",
      "Cura 3d8 + Fé em um ou divide 2d8 + Fé entre até 3"
    ]
  },
  {
    "god": "ceres",
    "id": "frutos-colheita",
    "name": "Frutos da Boa Colheita",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "Fruto recebido · 1d4 + Fé ao consumir",
      "Fruto recebido · 1d6 + Fé ao consumir",
      "Fruto recebido · 1d8 + Fé · possível alívio de fadiga"
    ]
  },
  {
    "god": "ceres",
    "id": "crescimento-purificacao",
    "name": "Crescimento e Purificação",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "Cobertura leve criada pela vegetação"
    ]
  },
  {
    "god": "ceres",
    "id": "geocinese",
    "name": "Geocinese",
    "source": "Ceres",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "Cobertura simples de terra",
      "Barreira ou trincheira de terra",
      "Abrigo criado no terreno"
    ]
  }
];
  additions.push(...[
  {
    "god": "juventas",
    "source": "Juventas",
    "id": "aura-protecao",
    "name": "Aura da Proteção",
    "rounds": [
      0,
      0,
      0
    ],
    "labels": [
      "+1 em resistências enquanto na aura",
      "+2 em resistências enquanto na aura",
      "+3 em resistências · repetir uma falha por combate"
    ]
  },
  {
    "god": "juventas",
    "source": "Juventas",
    "id": "discipula-vida",
    "name": "Discípula da Vida",
    "rounds": [
      1,
      2,
      2
    ],
    "labels": [
      "Vantagem em resistências · cura maximizada",
      "Vantagem em resistências · Defesa +1 · cura maximizada",
      "Vantagem em resistências · Defesa +2 · cura maximizada"
    ]
  },
  {
    "god": "jano",
    "source": "Jano",
    "id": "julgamento-possibilidades",
    "name": "Julgamento das Possibilidades",
    "rounds": [
      2,
      3,
      3
    ],
    "labels": [
      "+1 em Defesa, Intuição e reposicionamento na área",
      "+1 em Defesa, Intuição e reposicionamento na área",
      "+2 em Defesa, Intuição e reposicionamento na área"
    ]
  },
  {
    "god": "aeolos",
    "source": "Aeolos",
    "id": "dominio-correntes",
    "name": "Domínio das Correntes",
    "rounds": [
      2,
      3,
      3
    ],
    "labels": [
      "+2 em Defesa, deslocamento e ações coordenadas na área"
    ]
  },
  {
    "god": "bellona",
    "source": "Bellona",
    "id": "gloria-roma",
    "name": "Glória de Roma",
    "rounds": [
      2,
      2,
      3
    ],
    "labels": [
      "+1 em ataques corpo a corpo e contra medo e desorganização",
      "+1 em ataques corpo a corpo (+2 com dois aliados próximos afetados)",
      "+2 em testes, ataques, defesas e resistências · RD 1d6 uma vez por turno"
    ]
  },
  /* ---- Vesta (efeitos em aliados; textos resumidos do Core) ---- */
  {
    "god": "vesta", "source": "Vesta", "id": "manto-chama", "name": "Manto da Chama Sagrada",
    "rounds": [2, 2, 2],
    "labels": [
      "+1 Defesa · reduz o 1º dano de cada turno em 1d6 + Fé · +1d4 de HP no início do turno",
      "+2 Defesa · reduz o 1º dano de cada turno em 1d8 + Fé · +1d4 de HP no início do turno",
      "+2 Defesa · reduz o 1º dano de cada turno em 2d6 + Fé · +1d4 de HP no início do turno"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "bencao-ignea", "name": "Bênção Ígnea",
    "rounds": [2, 2, 3],
    "labels": [
      "+1 em ataque ou defesa (o que foi escolhido na conjuração)",
      "+2 em ataque ou defesa (o que foi escolhido para você)",
      "+3 em ataque ou defesa (o que foi escolhido para você) · +1d4 em toda cura recebida"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "laminas-lareira", "name": "Lâminas da Lareira",
    "rounds": [2, 2, 3],
    "labels": [
      "+1d4 de dano ígneo ao acertar com a arma imbuída",
      "+1d4 de dano ígneo ao acertar com a arma imbuída",
      "+1d6 de dano ígneo ao acertar com a arma (ou ataque natural/desarmado)"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "chamas-curativas", "name": "Chamas Curativas",
    "rounds": [0, 0, 1],
    "labels": [
      "Cura imediata · 1d6 + Fé",
      "Cura imediata · 2d6 + Fé · pode remover ou reduzir uma condição leve",
      "Cura 3d6 + Fé · +1d4 de HP no início do próximo turno"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "bastiao-esperanca", "name": "Bastião da Esperança",
    "rounds": [2, 3, 3],
    "labels": [
      "Na área: dados de cura de HP ou sanidade no valor máximo, 1 vez por turno",
      "Na área: dados de cura de HP ou sanidade sempre no valor máximo",
      "Na área: curas no máximo · 1º aliado curado na rodada ganha 1d6 de HP ou sanidade temporária"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "santuario-vesta", "name": "Santuário de Vesta",
    "rounds": [2, 3, 3],
    "labels": [
      "Na área: reduz o 1º dano de cada turno em 1d8 + Fé · +1d8 + Fé de HP no início do turno",
      "Na área: reduz o 1º dano de cada turno em 2d6 + Fé · +1d10 + Fé de HP no início do turno",
      "Na área: reduz o 1º dano de cada turno em 2d8 + Fé · 1ª queda a 0 HP fica com 1 HP · +2d6 + Fé de HP no início do turno"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "presenca-lar", "name": "Presença do Lar",
    "rounds": [0, 0, 0],
    "labels": [
      "+1 contra medo leve, pressão emocional, desespero e frio sobrenatural (perto da prole)",
      "+2 contra medo, Abalado, hesitação, pânico leve e instabilidade emocional (perto da prole)",
      "+2 contra medo e Abalado · 1 vez por combate, ignora Abalado ou Apavorado por 1 turno"
    ]
  },
  /* ---- Febo ---- */
  {
    "god": "febo", "source": "Febo", "id": "auxilio-luminoso", "name": "Auxílio Luminoso",
    "rounds": [1, 1, 1],
    "labels": [
      "+1 em um ataque, defesa, resistência ou teste até o próximo turno",
      "+2 em um ataque, defesa, resistência ou teste até o próximo turno",
      "+2 (ou +3 se for o único alvo) em um ataque, defesa, resistência ou teste até o próximo turno"
    ]
  },
  /* ---- Victoria (kit atual no Core) ---- */
  {
    "god": "victoria", "source": "Victoria", "id": "clamor-vitoria", "name": "Clamor da Vitória",
    "rounds": [0, 2, 3],
    "labels": [
      "1d8 + Carisma de energia temporária · +1 na próxima ação ligada ao objetivo",
      "2d8 + Carisma de energia temporária · +2 contra medo, intimidação e pressão psicológica",
      "2d8 + Carisma de energia temporária · +2 contra medo · crítico, inimigo derrotado ou obstáculo superado: +1d8 de energia"
    ]
  },
  {
    "god": "victoria", "source": "Victoria", "id": "estandarte-vitoria", "name": "Estandarte da Vitória",
    "rounds": [0, 2, 3],
    "labels": [
      "Recupera 2d8 + Carisma de sanidade (ou sanidade temporária)",
      "Sanidade 2d10 + Carisma · +2 contra medo, desespero e pressão psicológica",
      "Sanidade 2d12 + Carisma · +2 contra medo · resistência contra desistência e colapso emocional"
    ]
  },
  {
    "god": "victoria", "source": "Victoria", "id": "presenca-triunfante", "name": "Presença Triunfante",
    "rounds": [0, 0, 0],
    "labels": [
      "Vantagem na próxima rolagem · 1 vez por combate ou cena de disputa",
      "Vantagem na próxima rolagem · 1 vez por combate ou cena de disputa",
      "Vantagem na próxima rolagem · 1 vez por combate ou cena de disputa"
    ]
  },
  /* ---- Aquilon (só a 3ª estaca beneficia aliados) ---- */
  {
    "god": "aquilon", "source": "Aquilon", "id": "muralha-norte", "name": "Muralha do Norte",
    "rounds": [2, 2, 3],
    "labels": [
      "Cobertura atrás da muralha",
      "Cobertura atrás da muralha",
      "+2 em defesa contra ataques à distância (protegido pela muralha)"
    ],
    "min": 2
  },
  {
    "god": "aquilon", "source": "Aquilon", "id": "inverno-primordial", "name": "Inverno Primordial",
    "rounds": [2, 3, 3],
    "labels": [
      "Dentro da área",
      "Dentro da área",
      "Ignora penalidades de frio · +2 em deslocamento ou defesa dentro da área"
    ],
    "min": 2
  },
  /* ---- Bônus da própria prole (passivas situacionais, como o Senhor do Dia).
         Só aparecem para quem tem a passiva; ative quando a condição valer. ---- */
  {
    "god": "febo", "source": "Febo", "id": "bencao-sol", "name": "Bênção do Sol", "self": true,
    "rounds": [0, 0, 0],
    "labels": ["+1 em d20 · sob luz solar direta", "+2 em d20 · sob luz solar direta", "+3 em d20 · sob luz solar direta"],
    "nota": "Bônus da própria prole. Não vale em ambientes fechados, subterrâneos ou isolados da luz do sol, mesmo que seja dia lá fora."
  },
  {
    "god": "febo", "source": "Febo", "id": "gemeo-cacadora", "name": "Gêmeo da Caçadora", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+2 de dano nos ataques · lutando ao lado de uma Caçadora ou prole de Diana",
      "+2 de dano ao lado de Caçadora/prole de Diana · curas nelas ganham +1 dado",
      "+2 de dano ao lado de Caçadora/prole de Diana · curas nelas +1 dado · 1× por combate, +1d4 no próximo ataque, teste ou resistência dela"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "guardiao-fogo", "name": "Guardião do Fogo Sagrado", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1 Defesa · protegendo um aliado, bloqueando passagem ou em posição defensiva",
      "+1 Defesa em posição defensiva · 1× por rodada, reduz 1d6 + Fé de dano físico de um aliado próximo",
      "+1 Defesa em posição defensiva · 1× por rodada, reduz 1d8 + Fé de dano físico ou na sanidade de um aliado próximo"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "chama-intocavel", "name": "Chama Intocável", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "Resistência a fogo comum",
      "Imune a fogo comum · vantagem contra fogo mágico, explosões ígneas e calor sobrenatural",
      "+1d6 + Fé de HP no início do turno em contato com fogo · até 3 vezes por combate"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "juramento-absoluto", "name": "Juramento Absoluto", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "Percebe má-fé em um juramento marcado",
      "+1d4 em Intuição, Persuasão, Intimidação ou teste social ao proteger ou cobrar um juramento marcado",
      "+1d4 em testes sociais pelo juramento · 1× por cena, +2 na próxima ação social, defensiva ou protetiva"
    ],
    "min": 1
  },
  {
    "god": "vesta", "source": "Vesta", "id": "pureza-inabalavel", "name": "Pureza Inabalável", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1d4 contra charme, manipulação emocional e controle mental leve",
      "+1d4 contra charme, manipulação emocional e controle mental leve",
      "+1d4 contra charme, manipulação emocional e controle mental leve"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "vigilia-lar", "name": "Vigília do Lar", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1d4 em Percepção, Intuição ou Sobrevivência · de vigília ou guardando um descanso",
      "+1d4 de vigília · aliados descansando sob sua guarda não são surpreendidos por ameaças comuns",
      "+1d4 de vigília · 1× por cena, pede ao narrador um sinal de perigo iminente"
    ]
  },
  {
    "god": "vesta", "source": "Vesta", "id": "chama-permanente", "name": "Chama Permanente", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1d4 contra Fatigado, desgaste físico, frio, vigília prolongada e exaustão leve",
      "+1d4 contra Fatigado, desgaste físico, frio, vigília prolongada e exaustão leve",
      "+1d4 contra Fatigado, desgaste físico, frio, vigília prolongada e exaustão leve"
    ]
  },
  {
    "god": "victoria", "source": "Victoria", "id": "instinto-vitoria", "name": "Instinto da Vitória", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1 contra a fonte que te levou a 1/3 do HP ou da sanidade",
      "+2 em ataque, defesa ou resistência contra essa fonte",
      "+2 contra essa fonte · 1× na cena, repete uma rolagem falha contra ela"
    ],
    "nota": "Bônus da própria prole. Ativa uma vez por cena; termina no fim da cena ou quando a ameaça for derrotada ou removida."
  },
  {
    "god": "victoria", "source": "Victoria", "id": "coragem-evidente", "name": "Coragem Evidente", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1 contra medo, intimidação, desespero e efeitos de desistência ou rendição",
      "+2 contra medo, intimidação, desespero e efeitos de desistência ou rendição",
      "+2 contra medo e desistência · 1× por cena, repete a resistência que falhou"
    ]
  },
  {
    "god": "victoria", "source": "Victoria", "id": "competitividade-natural", "name": "Competitividade Natural", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1d4 em Acrobacia, Atletismo ou iniciativa · numa corrida, perseguição ou disputa direta",
      "+1d4 em Acrobacia, Atletismo ou iniciativa · numa corrida, perseguição ou disputa direta",
      "+1d4 em Acrobacia, Atletismo ou iniciativa · numa corrida, perseguição ou disputa direta"
    ]
  },
  {
    "god": "victoria", "source": "Victoria", "id": "pressagio-triunfo", "name": "Presságio do Triunfo", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1 em iniciativa",
      "+2 em iniciativa · +1 na primeira ação do primeiro turno",
      "+2 em iniciativa · 1º turno: deslocamento extra e vantagem na 1ª rolagem de perseguição ou disputa"
    ]
  },
  {
    "god": "victoria", "source": "Victoria", "id": "asas-gloria", "name": "Asas da Glória", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+1 na próxima rolagem · ao voar para perseguir, alcançar um objetivo ou tomar posição (1× por turno)",
      "+1 na próxima rolagem · ao voar para perseguir, alcançar um objetivo ou tomar posição (1× por turno)",
      "+1 na próxima rolagem · ao voar para perseguir, alcançar um objetivo ou tomar posição (1× por turno)"
    ]
  },
  {
    "god": "aquilon", "source": "Aquilon", "id": "folego-primordial", "name": "Fôlego do Vento Primordial", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "+2 em resistências contra sufocamento, gases, fumaça, ar rarefeito, frio extremo e pressão",
      "+2 nessas resistências · respira em grandes altitudes e tempestades",
      "+2 nessas resistências · não sofre asfixia em ambientes extremos comuns ou mágicos moderados"
    ]
  },
  {
    "god": "aquilon", "source": "Aquilon", "id": "corpo-vento", "name": "Corpo de Vento", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "Plana e reduz dano de queda",
      "+1 em esquiva · durante combate aéreo",
      "+2 em esquiva ou reposicionamento · em espaço aéreo aberto"
    ],
    "min": 1
  },
  {
    "god": "aquilon", "source": "Aquilon", "id": "voz-ventos", "name": "Voz dos Ventos", "self": true,
    "rounds": [0, 0, 0],
    "labels": [
      "Compreende frases simples de uma língua ouvida",
      "Comunicação funcional em línguas ouvidas na cena",
      "+1d4 em tradução ou investigação sonora relevante"
    ],
    "min": 2
  }
]);
  // Efeitos de Iuppiter em aliados (kits.json, 29/12/2026). soma: o que entra na conta em cada estaca.
  const vezes3 = x => [x, x, x];
  const additionsJupiter = [
    {id:'r-aguia-de-ouro', name:'Aquila', rounds:[0,0,0], labels:vezes3('+1 na iniciativa · +1 em Percepção e contra medo'), soma:vezes3({initiative:1})},
    {id:'r-calor-da-manha', name:'Calor da Manhã', rounds:[0,0,0], labels:vezes3('1d6 + Fé de HP temporário · +1 no próximo d20 (encerre depois de rolar)'), soma:vezes3({d20:1})},
    {id:'r-stator', name:'Iuppiter Stator', rounds:[2,2,2], labels:vezes3('+2 contra medo · encerra Abalado e Apavorado')},
    {id:'r-aerossinais', name:'Aerossinais', rounds:[0,0,0], labels:vezes3('+2 na iniciativa · não pode ser surpreendido até o fim da cena'), soma:vezes3({initiative:2})},
    {id:'r-palavra-do-capitolio', name:'Palavra do Capitólio', rounds:[1,1,1], labels:vezes3('+2 no próximo ataque · +1 na Defesa até o fim do próximo turno'), soma:vezes3({attack:2, defense:1})},
    {id:'r-escudo-do-capitolio', name:'Escudo do Capitólio', rounds:[2,2,2], labels:vezes3('+2 na Defesa · reduz em 3 o dano à distância'), soma:vezes3({defense:2})},
    {id:'r-imperium-iovis-r', name:'Imperium Iovis', rounds:[2,2,3], labels:['+1 em ataques e Resistências','+2 em ataques · +1 em Resistências','+2 em ataques · +1 em Resistências'], soma:[{attack:1, resistance:1},{attack:2, resistance:1},{attack:2, resistance:1}]},
    {id:'r-egide-do-optimo', name:'Égide do Ótimo', rounds:[3,3,3], labels:['Reduz em 4 todo dano','Reduz em 5 todo dano','Reduz em 5 todo dano · raio de 3 m'], soma:[{reduction:4},{reduction:5},{reduction:5}]},
    {id:'r-feretrius', name:'Iuppiter Feretrius', rounds:[0,0,0], labels:vezes3('+2 em ataques até o fim do combate'), soma:vezes3({attack:2})},
    {id:'r-victor', name:'Iuppiter Victor', rounds:[3,3,4], labels:['+2 em ataques · +1d8 no primeiro acerto do turno','+2 em ataques · +1d10 no primeiro acerto do turno','+2 em ataques · +1d10 no primeiro acerto do turno'], soma:vezes3({attack:2})},
    {id:'r-optimus-maximus', name:'Optimus Maximus', rounds:[3,3,4], labels:['+2 em ataques, Defesa e Resistências · imune a medo e charme','+2 em ataques, Defesa e Resistências · recupera 2d8 HP por turno','+2 em ataques, Defesa e Resistências · recupera 2d8 HP por turno'], soma:vezes3({attack:2, defense:2, resistance:2})},
    {id:'r-rei-dos-deuses', name:'Rei dos Deuses', rounds:[3,4,4], labels:vezes3('+2 em todas as rolagens de d20 · uma ação adicional no primeiro turno'), soma:vezes3({d20:2})}
  ].map(e => ({god:'iuppiter', source:'Júpiter', piloto:true, ...e}));
  const doDeus = (god, source, lista) => lista.map(e => ({god, source, piloto:true, ...e}));
  additionsJupiter.push(
    ...doDeus('juventas', 'Juventas', [
      {id:'r-toga-viril', name:'Toga Viril', rounds:[0,0,0], labels:vezes3('+1 na Defesa a até 10 m · só para nível menor que o de quem concede'), soma:vezes3({defense:1})},
      {id:'r-manto-da-juventude', name:'Manto da Juventude', rounds:[1,1,1], labels:vezes3('1d8 + Fé de HP temporário · +1 na Defesa'), soma:vezes3({defense:1})},
      {id:'r-escudo-dos-inocentes', name:'Escudo dos Inocentes', rounds:[2,2,2], labels:vezes3('+2 na Defesa · o primeiro ataque contra você na rodada sofre −2'), soma:vezes3({defense:2})},
      {id:'r-egide-viva', name:'Égide Viva', rounds:[2,2,3], labels:['Reduz em 5 todo dano · +2 em Resistências','Reduz em 7 todo dano · +2 em Resistências','Reduz em 7 todo dano · +2 em Resistências'], soma:[{reduction:5, resistance:2},{reduction:7, resistance:2},{reduction:7, resistance:2}]}
    ]),
    ...doDeus('fobetor', 'Fobetor', [
      {id:'r-senhor-dos-pesadelos', name:'Senhor dos Pesadelos', rounds:[3,3,4], labels:['+2 na Defesa · corpo a corpo causa +2d8 de Sanidade','+2 na Defesa · corpo a corpo causa +2d10 de Sanidade','+2 na Defesa · corpo a corpo causa +2d10 de Sanidade'], soma:vezes3({defense:2})}
    ]),
    ...doDeus('timor', 'Timor', [
      {id:'r-muralha-viva', name:'Muralha Viva', rounds:[2,2,2], labels:vezes3('+1 na Defesa · inimigos colados sofrem −2 contra os outros'), soma:vezes3({defense:1})},
      {id:'r-gigante-no-campo', name:'Gigante no Campo', rounds:[3,3,4], labels:['+2 na Defesa · +2d6 no primeiro acerto do turno','+2 na Defesa · +2d8 no primeiro acerto do turno','+2 na Defesa · +2d8 no primeiro acerto do turno'], soma:vezes3({defense:2})}
    ]),
    ...doDeus('letum', 'Letum', [
      {id:'r-furia', name:'Fúria de Letum', rounds:[3,3,3], labels:vezes3('+2 no dano corpo a corpo · reduz em 2 o dano físico · vantagem em Força'), soma:vezes3({meleeDamage:2, physicalReduction:2})},
      {id:'v-persistencia-letum', name:'Persistência de Letum', rounds:[2,2,2], labels:vezes3('+2 no dano corpo a corpo · reduz em 1d6 o primeiro dano físico da rodada'), soma:vezes3({meleeDamage:2})}
    ])
  );
  const archived = new Set(['exploradora-natural','crescimento-purificacao','geocinese']);
  for (const effect of [...additions, ...additionsJupiter]) {
    catalog.push({...effect, archived:archived.has(effect.id), summary:t => effect.labels[t] || effect.labels[0]});
  }
  const casterName = value => typeof value === 'string' ? value.trim().slice(0,60) : '';
  // Fontes de Netuno têm durações próprias. Registros da mesma habilidade mantêm a duração por fonte.
  const same = (e, def, caster) => e.id === def.id && (def.god !== 'netuno' || (e.caster || '').toLowerCase() === caster.toLowerCase());
  const find = id => catalog.find(def => def.id === id);
  function aceitaQuerido(def, tier) {
    return !!def && !def.self && def.id !== 'mau-agouro' && def.id !== 'chamado-oceano' && def.rounds[tier] > 0;
  }
  function normalize(list) {
    const result = [];
    for (const entry of Array.isArray(list) ? list : []) {
      const def = find(entry?.id);
      if (!def || ![0,1,2].includes(entry.tier) || entry.tier < (def.min || 0) || result.some(e => same(e,def,casterName(entry.caster)) || e.id === def.conflict)) continue;
      const querido = entry.querido === true && aceitaQuerido(def, entry.tier);
      const max = def.rounds[entry.tier] + Number(querido);
      if (max && !(Number.isInteger(entry.rounds) && entry.rounds > 0)) continue;
      result.push({id:def.id, querido, caster:casterName(entry.caster), formation:def.id==='gloria-roma' && entry.tier===1 && entry.formation===true, fire:def.id === 'bencao-oceanica' && entry.tier === 2 && entry.fire === true, tier:entry.tier, rounds:max ? Math.min(entry.rounds,max) : 0});
    }
    return result;
  }
  function add(state, id, tier, sourceName = '', fire = false, comQuerido = false) {
    const def = find(id);
    if (!def || ![0,1,2].includes(tier)) return 'Selecione um efeito e a estaca de quem o concedeu.';
    const list = state.receivedEffects || [];
    if (tier < (def.min || 0)) return 'O benefício para aliados exige uma estaca maior.';
    const caster = casterName(sourceName);
    if (list.some(e => same(e,def,caster))) return 'Este efeito já está ativo.';
    if (list.some(e => e.id === def.conflict)) return 'Encerre ' + find(def.conflict).name + ' antes de aplicar este efeito.';
    const querido = comQuerido === true && aceitaQuerido(def, tier);
    state.receivedEffects = [...list, {id, tier, caster, querido, fire:id === 'bencao-oceanica' && tier === 2 && fire === true, rounds:def.rounds[tier] + Number(querido)}];
    return '';
  }
  function advance(state) {
    state.receivedEffects = (state.receivedEffects || []).filter(e => e.rounds !== 1)
      .map(e => e.rounds ? {...e, rounds:e.rounds - 1} : e);
  }
  function bonuses(state) {
    const list = state.receivedEffects || [];
    const highest = id => Math.max(-1, ...list.filter(e => e.id === id).map(e => e.tier));
    const mist = highest('bencao-oceanica'), storm = highest('cataclismo');
    const defense = mist < 0 ? 0 : mist === 0 ? 1 : 2;
    const daylight = highest('senhor-dia') + 1;
    const sol = highest('bencao-sol') + 1; // Bênção do Sol (Febo): +1/+2/+3 em d20 sob luz solar direta
    const guardiao = highest('guardiao-fogo') >= 0 ? 1 : 0; // Guardião do Fogo Sagrado (Vesta): +1 Defesa em posição defensiva
    const mantoV = highest('manto-chama'), manto = mantoV < 0 ? 0 : mantoV === 0 ? 1 : 2; // Manto da Chama Sagrada (Vesta)
    const dedication = list.find(e => e.id === 'dedicacao-compartilhada');
    const fortune = list.find(e => e.id === 'bencao-boa-hora' || e.id === 'mau-agouro');
    const aura = highest('aura-protecao') + 1, life = highest('discipula-vida');
    const janus = highest('julgamento-possibilidades');
    const insight = janus < 0 ? 0 : janus === 2 ? 2 : 1;
    const glory = list.find(e => e.id === 'gloria-roma');
    const melee = !glory || glory.tier === 2 ? 0 : (glory.tier === 1 && glory.formation ? 2 : 1);
    const extra = {physicalReduction:0, meleeDamage:0, attack:0, initiative:0, d20:0, defense:0, resistance:0, reduction:0};
    for (const e of list) for (const [k,v] of Object.entries(find(e.id)?.soma?.[e.tier] || {})) extra[k] += v;
    return {physicalReduction:extra.physicalReduction, meleeDamage:extra.meleeDamage, attack:extra.attack, initiative:extra.initiative, dia:daylight, aura, resistance:aura + extra.resistance, advantage:life >= 0, melee, insight, stealth:highest('veu-natureza') === 2 ? 3 : 0, defense:extra.defense + defense + manto + guardiao + insight + Math.max(0,life) + (highest('dominio-correntes') >= 0 ? 2 : 0), reduction:extra.reduction + defense + (storm < 0 ? 0 : storm === 0 ? 2 : 4), d20:extra.d20 + daylight + sol + (glory?.tier === 2 ? 2 : 0) + (dedication ? dedication.tier + 1 : 0),
      fortune:fortune ? (fortune.id === 'mau-agouro' ? -1 : 1) : 0};
  }
  /* "Aliados" inclui quem conjurou (Dono, 29/12/2026): ao usar a habilidade, o efeito entra também na própria
     ficha. Ficam de fora os que miram um só aliado e os que dependem de derrubar o alvo. */
  const SO_ALIADO = new Set(['r-manto-da-juventude', 'r-feretrius']);
  function aoUsar(state, id, est) {
    const def = catalog.find(e => e.id === id && e.piloto);
    if (!def || SO_ALIADO.has(id)) return '';
    const antes = state.receivedEffects || [];
    state.receivedEffects = antes.filter(e => e.id !== id);
    const erro = add(state, id, est >= 30 ? 2 : est >= 16 ? 1 : 0);
    if (erro) { state.receivedEffects = antes; return ''; }
    return def.name;
  }
  window.FichaEfeitos = {aoUsar, catalog, find, aceitaQuerido, normalize, add, advance, bonuses};
})();