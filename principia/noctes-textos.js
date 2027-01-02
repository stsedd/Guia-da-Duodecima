/* Noctes Romanae · textos (01/01/2027)
   As pesquisas que a comunidade publica no fórum do Discord. O crédito é sempre do PERSONAGEM, nunca do jogador.
   Para incluir outra, acrescente um objeto à lista (as mais novas primeiro):
     id        endereço (#page:noctes:<id>), só letras minúsculas, números e hífen;
     titulo, subtitulo (opcional), pesquisa (nome do personagem), assunto (um de ASSUNTOS);
     resumo    o que aparece na lista do começo, quando há mais de uma pesquisa;
     imagem    opcional, guardada para a lista; as figuras do texto vão no html (<figure class="nx-fig">);
     curto     true = nota curta, sem tempo de leitura;
     html      o texto. Cada <h2> vira um subtítulo da pesquisa;
     fontes    [{ grupo, itens: [[nome, link]] }]. */
window.NOCTES_ROMANAE = {
  ASSUNTOS: ['Religião', 'Política', 'Guerra', 'Cotidiano', 'Personalidades'],
  estudos: [
    {
      id: 'salios',
      titulo: 'Sálios',
      subtitulo: 'Os dançarinos-sacerdotes que Roma levava a sério',
      pesquisa: 'Carolina Pereira',
      assunto: 'Religião',
      resumo: 'Uma Roma que desconfiava de dança tinha, no coração do seu calendário religioso, um colégio de sacerdotes que dançava em público, armado, todos os anos.',
      imagem: { src: 'assets/principia/noctes/salios.webp', alt: 'Escudo redondo com dois recortes na borda e uma espada apoiada sobre ele', foco: '50% 42%' },
      html: `
<p>Pensa numa Roma que desconfiava de dança – e mesmo assim tinha, no coração do seu calendário religioso, um colégio de sacerdotes que dançava em público, armado, todos os anos. Esse é o paradoxo dos Sálios (do latim <em>salire</em>, “saltar”). Eles são a melhor porta de entrada para entender como Roma via a dança: nunca como arte ou lazer, mas como coisa séria, cívica e perigosa.</p>
<h2>Quem eram</h2>
<p>Os Sálios eram dois colégios de doze sacerdotes cada, os <em>Salii Palatini</em> (ligados ao culto de Marte no Palatino) e os <em>Salii Collini</em> ou <em>Agonales</em> (ligados ao Quirinal). Segundo a tradição, o primeiro colégio foi fundado pelo próprio Numa Pompílio – o rei religioso de Roma –, e o segundo por Tulo Hostílio, o rei guerreiro. Ou seja: a dança entra na cidade junto com a fundação das instituições religiosas.</p>
<p>Eram escolhidos entre jovens patrícios, de pais vivos (<em>patrimi et matrimi</em>), e serviam por tempo determinado antes de voltar à vida comum. Não era uma casta fechada de profissionais: era um cargo de honra que um jovem aristocrata exercia e depois deixava.</p>
<h2>O que faziam</h2>
<p>O núcleo do rito era a procissão dançada de março e outubro. Vestidos de túnica curta e colorida, com elmo, espada e uma pequena capa, os Sálios percorriam a cidade em fila, batendo ritmicamente o escudo – o <em>ancile</em> – com uma lança ou bastão. O passo era o <em>tripudium</em>: um ritmo de três tempos, marcação de dança guerreira. Paravam em pontos fixos da cidade para dançar e cantar.</p>
<p>O canto era o <em>carmen Saliare</em>, um latim tão arcaico que já os romanos do fim da República não entendiam direito. Isso é revelador: o rito era antigo demais para ser compreendido, e por isso mesmo era preservado com cuidado quase arqueológico. Roma não descartava o que não entendia – guardava.</p>
<p>Em março, abriam a estação de guerra (era quando os <em>ancilia</em> “se moviam”); em outubro, encerravam-na. A dança marcava, literalmente, o calendário militar e religioso da cidade.</p>
<h2>O escudo caído do céu</h2>
<figure class="nx-fig"><img src="assets/principia/noctes/salios.webp" alt="Escudo redondo com dois recortes na borda e uma espada apoiada sobre ele" width="736" height="920" loading="lazy" decoding="async"><figcaption>Escudo e espada. Imagem ilustrativa: não é um ancile romano.</figcaption></figure>
<p>O objeto central era o <em>ancile</em>, um escudo sagrado que, segundo a lenda, caiu do céu no reinado de Numa como garantia do domínio romano. Para que ninguém o roubasse, o rei mandou fazer onze cópias idênticas – e os Sálios guardavam todos os doze, sem que se soubesse qual era o verdadeiro. A dança, portanto, protegia um segredo: o objeto mais precioso de Roma era movido em procissão por sacerdotes que talvez não soubessem qual dos doze carregavam.</p>
<blockquote aria-hidden="true">Roma não descartava o que não entendia – guardava.</blockquote>
<h2>Como Roma via a dança</h2>
<p>Aqui está o ponto que mais interessa. Roma não era uma civilização que desprezava a dança – era uma civilização que desconfiava dela fora do controle ritual.</p>
<p><strong>Dentro do rito, a dança era sagrada.</strong> Os Sálios, os Arvales (que dançavam o <em>carmen Arvale</em>), as danças dos Lupercos e das virgens nos cultos antigos: tudo isso era <em>religio</em>, não entretenimento. Dançar ali era obedecer, não exibir-se.</p>
<p><strong>Fora do rito, a dança era suspeita.</strong> Cícero, em <em>Pro Murena</em>, ataca a dança como atividade indigna de um cidadão sério. O cidadão romano ideal era grave, contido, dono do próprio corpo. Um homem que dançasse em festa podia ser visto como efeminado ou desregrado – a acusação clássica contra Marco Antônio, que teria dançado em público.</p>
<p>E, ao mesmo tempo, Roma adorava ver dança. Nos teatros e nos banquetes havia dançarinos e dançarinas profissionais, mimos, pantomimas – espetáculos de dança narrativa que eram o grande sucesso popular da época imperial. Mas eram, em geral, escravos, libertos ou estrangeiros. A dança era coisa de quem não tinha o corpo próprio: quem dançava por dinheiro não era cidadão de bem.</p>
<p>Essa contradição é a chave: o mesmo gesto é sagrado quando o corpo é de um sacerdote patrício e suspeito quando o corpo é de um profissional. Roma não tinha um problema com a dança; tinha um problema com quem dançava e por quê.</p>
<h2>Por que isso importa</h2>
<p>Os Sálios mostram que a dança, em Roma, era uma tecnologia de memória e de fronteira. O <em>tripudium</em> marcava o tempo da guerra; a procissão redesenhava o espaço da cidade; o canto arcaico guardava uma língua que ninguém mais falava. Era dança como arquivo – e como declaração de que a cidade tinha um corpo coletivo, que se movia junto e em ordem.</p>
<p>Quando a dança saiu desse enquadramento e virou espetáculo de indivíduos, Roma passou a olhá-la com a mesma desconfiança com que olhava qualquer coisa que escapasse ao controle da <em>gravitas</em>. Os Sálios são o lembrete de que a desconfiança não era contra o movimento – era contra o movimento sem dono.</p>`,
      fontes: [
        { grupo: 'Textos antigos', itens: [
          ['Plutarco, Vida de Numa, 13', 'https://www.perseus.tufts.edu/hopper/text?doc=Perseus:text:1999.01.0022'],
          ['Tito Lívio, Ab Urbe Condita, 1.20', 'https://www.perseus.tufts.edu/hopper/text?doc=Perseus:text:1999.02.0159'],
          ['Dionísio de Halicarnasso, Antiguidades Romanas, 2.70', 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Dionysius_of_Halicarnassus/2B*.html'],
          ['Sêneca, Epístolas, 15', 'https://en.wikisource.org/wiki/Moral_letters_to_Lucilius/Letter_15']
        ] },
        { grupo: 'Obras de consulta', itens: [
          ['Logeion / Lewis & Short, verbete Salii', 'https://logeion.uchicago.edu/salii'],
          ['Glossary of Ancient Roman Religion', 'https://centipedia.org/articles/glossary-of-ancient-roman-religion'],
          ['W. Warde Fowler, The Religious Experience of the Roman People', 'https://alb-lang.org/library/read/23349'],
          ['Catholic Encyclopedia, verbete “Dancing”', 'https://apostoliccodex.com/library/dictionary/catholic/d/dancing']
        ] }
      ]
    }
  ]
};
