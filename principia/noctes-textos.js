/* Noctes Romanae · textos (01/01/2027)
   As pesquisas que a comunidade publica no fórum do Discord. O crédito é sempre do PERSONAGEM, nunca do jogador.
   Para incluir outra, acrescente um objeto à lista (as mais novas primeiro):
     id        endereço (#page:noctes:<id>), só letras minúsculas, números e hífen;
     titulo, subtitulo (opcional), pesquisa (nome do personagem; vazio = sem crédito por enquanto), tags (uma ou mais de TAGS,
               as mesmas do fórum; o filtro mostra só as que já têm pesquisa);
     resumo    o que aparece na lista do começo, quando há mais de uma pesquisa;
     imagem    opcional, guardada para a lista; as figuras do texto vão no html (<figure class="nx-fig">);
     curto     true = nota curta, sem tempo de leitura;
     html      o texto. Cada <h2> vira um subtítulo da pesquisa. Figuras: nx-fig (ao lado do
               texto), nx-fig nx-fig--larga (largura toda) e várias dentro de <div class="nx-figs"> (ou nx-figs--3);
     fontes    [{ grupo, itens: [[nome, link]] }]. */
window.NOCTES_ROMANAE = {
  TAGS: ['História', 'Figuras históricas', 'Religião & culto', 'Festas & calendário', 'A legião', 'Política & cargos', 'Cotidiano', 'Aparência & moda', 'Cultura & sociedade', 'Arquitetura & lugares', 'Conhecimento', 'Latim & termos'],
  estudos: [
    {
      id: 'comer-fora',
      titulo: 'Os bares de Roma',
      subtitulo: 'Tabernas, popinas e hospedarias, e quem se sentava nelas',
      pesquisa: 'Miwa Ruriko',
      tags: ['Cultura & sociedade', 'Cotidiano'],
      resumo: 'Em cidades como Pompeia, comer na rua era necessidade, não luxo. O que se servia, como era um bar por dentro, quem frequentava e por que os imperadores implicavam com ele.',
      html: `
<p>Em cidades como Pompeia, comer fora era uma necessidade para boa parte da população, não apenas um luxo. As casas em geral não tinham o necessário pra preparar e comer com segurança em casa, e só uma pequena fração da população podia pagar uma moradia com cozinha e sala de jantar. Por isso a massa comia na rua, e a cidade tem cerca de 160 imóveis que podem ter sido bares e restaurantes, além de várias hospedarias. As estimativas variam conforme a contagem.</p>
<h2>Onde os romanos comiam e bebiam fora de casa?</h2>
<p>Os arqueólogos separam esses lugares em quatro tipos. O <em>hospitium</em> era uma hospedaria maior, com quartos pra alugar e, muitas vezes, comida e bebida pros hóspedes. A <em>stabula</em> era uma estalagem com pátio aberto cercado por cozinha, latrina e quartos, com estábulo nos fundos, em geral perto dos portões da cidade. A <em>taberna</em> vendia comida e bebida simples, e a <em>popina</em> servia comida e bebida e podia oferecer refeições sentadas. O termo <em>caupona</em> era usado de modo parecido, às vezes com alguns quartos, e o <em>lupanar</em> era o bordel. Uma popina costumava funcionar colada a um hospitium ou a uma stabula.</p>
<p>Os próprios romanos usavam esses termos sem muita distinção, então qualquer combinação de serviço e equipamento provavelmente existiu. Um detalhe curioso: <em>thermopolium</em>, que todo mundo usa hoje, aparece só em Plauto e provavelmente foi invenção dele.</p>
<h2>Como era um bar romano por dentro?</h2>
<p>O balcão era o coração do lugar: em L, de mármore, com cerca de 1,8 a 2,4 metros, uma panela de água fervendo e prateleiras de comida na parede do fundo, numa sala tão pequena que mal cabiam o dono e alguns ajudantes. No balcão ficavam embutidos grandes jarros de barro, os <em>dolia</em>, com a comida pra levar. A taberna de Sálvio, em Pompeia, tinha um balcão comprido ocupando quase a sala inteira, com banquinhos pros clientes.</p>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/termopolio.webp" alt="Balcão romano em L, pintado de amarelo e vermelho, com uma nereida sobre um cavalo-marinho no painel central" width="1080" height="810" loading="lazy" decoding="async"><figcaption>O balcão da popina da Regio V, em Pompeia, com a nereida e o hipocampo no painel da frente. As aberturas no tampo são dos dolia.</figcaption></figure>
<p>Outros lugares tinham salinhas com mesas pra comer e jogar, triclínios modestos de alvenaria imitando as salas dos ricos e um quarto dos fundos onde, mediante pagamento, se satisfaziam “outros apetites”.</p>
<p>A decoração podia ser caprichada. O balcão da popina da Regio V, em Pompeia, traz uma nereida cavalgando um hipocampo e animais provavelmente vendidos ali. O estabelecimento de Vetutius Placidus tinha um larário sob a proteção de Mercúrio, deus do comércio, e Baco, deus do vinho.</p>
<p>O vinho tinha preço na parede. Numa caupona de Herculano, um asse pagava o de pior qualidade, dois um melhor e quatro o Falerno, uma safra renomada.</p>
<p>No centro de Pompeia, a menos de dois quarteirões da rua mais movimentada, havia um aglomerado de estabelecimentos. O maior hospitium identificado recebia mais de 50 hóspedes e tinha um grande jardim. Ao lado, sem ligação interna, ficava o restaurante de Drusus, com uma inscrição elogiando o vinho e uma placa proibindo vadiagem, talvez por estar perto do Grande Lupanar, que tinha 10 quartos, com apenas um dos andares dedicado ao comércio sexual.</p>
<h2>E quem frequentava esses lugares?</h2>
<p>A hospitalidade privada era sagrada pros romanos: a relação entre um anfitrião e seu <em>hospes</em> (hóspede) valia até mais que a de sangue, com Júpiter vigiando a lei da hospitalidade. Por isso a hospedagem comercial atendia sobretudo quem não tinha essa rede: viajantes, comerciantes e marinheiros. As hospedarias ao longo das estradas e nos portões ganharam fama de atrair as classes baixas, pobres ou insignificantes demais pra ter conhecidos. Com o tempo, os mais ricos, ao viajar pra lugares onde ninguém os conhecia, também passaram a usar estabelecimentos à altura do seu status.</p>
<p>Pra elite, a popina era um antro. Juvenal descreve a clientela: assassinos, marinheiros, ladrões, escravos fugidos, carrascos, fabricantes de caixão e um sacerdote de Cibele caído de costas, num lugar onde um copo serve a todos e ninguém tem cama ou mesa só pra si.</p>
<p>Sêneca diz que o prazer é coisa baixa e fraca, que mora no bordel e no bar. Cícero coloca entre os ofícios <em>sordidi</em>, “desonrosos”, os que atendem aos prazeres dos sentidos, como peixeiros, açougueiros, cozinheiros e perfumistas. Vale lembrar que <em>sordidi</em> quer dizer desonroso ou vulgar, não “sórdido” no sentido de hoje.</p>
<p>Muita gente supôs que toda mulher que trabalhava numa taberna fosse prostituta. A lei romana dá alguma base: o código de Justiniano proíbe que uma escrava vendida com a condição de não se prostituir sirva numa taberna como pretexto pra isso. Mas o código teodosiano, do tempo de Constantino, distingue a esposa do dono da serva e protege as serviçais da acusação. Em Pompeia, o que se acha nos afrescos e nas inscrições não sustenta a ideia de que a maioria fosse prostituta, e os anúncios de preços de prostitutas aparecem só numa pequena minoria dos estabelecimentos.</p>
<p>As pinturas da caupona de Sálvio funcionam como quadrinhos da vida de bar. Em uma, dois clientes brigam pela atenção da garçonete. Em outra, uma partida de dados entre dois homens termina em briga, e o dono intervém pra expulsá-los. Algumas dessas pinturas são de cunho sexual, mas a maioria mostra o dia a dia, e isso levou alguns autores a classificar todo bar com esse tipo de arte como bordel, o que infla o número estimado de prostitutas.</p>
<h2>E o governo deixava isso em paz?</h2>
<p>Não exatamente. Em Roma, vários imperadores regularam o funcionamento desses lugares. Tibério proibiu a venda de doces. Calígula proibiu água quente e pratos cozidos durante o luto por sua irmã Drusila e mandou executar um homem que vendeu água quente. Cláudio baniu carnes cozidas e água quente, Nero deixou só legumes e verduras e Vespasiano só leguminosas.</p>
<p>As medidas miravam a clientela mais pobre, pra quem o bar era um espaço importante de convivência, e parecem ter ficado restritas à cidade de Roma, com pouco efeito.</p>
<p>Vale lembrar que a maior parte do que se sabe vem de Pompeia, no século I, e de textos de autores da elite que desprezavam esses lugares. Identificar um bar pela arqueologia é difícil, porque não há dois iguais e muitos perderam o segundo andar, que podia abrigar apartamentos, depósito, quartos de hóspedes ou a moradia do dono. Por isso as contagens de estabelecimentos são estimativas.</p>`,
      fontes: [
        { grupo: 'Fontes', itens: [
          ['Kevin O’Gorman, The Hospitality Review (2007)', 'https://strathprints.strath.ac.uk/5846/6/strathprints005846.pdf'],
          ['Nunc est bibendum, Popina, caupona, taberna: eating out in ancient Rome', 'https://nunc.ch/en/popina-caupona-taberna-eating-out-in-ancient-rome/']
        ] }
      ]
    },
    {
      id: 'arte-engenharia',
      titulo: 'Afrescos, esculturas e templos',
      subtitulo: 'A Hora da Estrela, episódio 2',
      pesquisa: 'Felicity Delyon Leclerc',
      tags: ['Cultura & sociedade', 'Arquitetura & lugares'],
      resumo: 'Os quatro estilos de afresco, o realismo das esculturas e a arquitetura dos templos, do jônico de Portunus ao domo do Panteão.',
      html: `
<p>Bem-vindos outra vez! Esse é o segundo episódio de A Hora da Estrela. Meu nome é Felicity Delyon Leclerc, sou acólita da I Coorte e o assunto que trago hoje é simples, mas muito interessante: a origem de mosaicos, afrescos e esculturas de Roma. Vou tratar também um pouco sobre a arquitetura dos templos.</p>
<p>Espero que gostem! Qualquer opinião ou ideia nova para o próximo episódio eu recebo no iMessage ou na Acta.</p>
<h2>Os afrescos</h2>
<p>Afresco vem do italiano <em>fresco</em>, que é referência à superfície úmida e à arte recém-aplicada. É uma técnica de pintura feita em um mural que está com o gesso ou a cal ainda úmida: a tinta se fixa à parede conforme ela seca. Ou seja, é uma pintura instantânea, que exige rapidez na construção da arte e atenção aos detalhes, pois não tem uma “borracha” para apagar os erros. Principalmente nas paredes revestidas por cal, que é um material corrosivo e que realiza carbonização, fixando os pigmentos da tinta de forma mais rápida do que outros materiais.</p>
<p>Esse tipo de arte surgiu primeiro com os gregos e os etruscos, sendo repassado para os romanos alguns anos depois, no século IV a.C. Geralmente era feito na parede de casas, em salões e grandes construções com simbologia religiosa ou política. Essa técnica de pintura era dividida em quatro estilos:</p>
<p><strong>Incrustação.</strong> Técnica sobre o gesso úmido para replicar textura de mármore, como se os tijolos fossem feitos da pedra de mármore. Seus primeiros registros datam do período helenístico até o século II a.C.</p>
<p><strong>Arquitetônico.</strong> Agora apenas a pintura era usada para transmitir profundidade e texturas, sem o gesso. O objetivo principal era fazer o observador pensar que estava vendo através de uma janela, devido à realidade da pintura.</p>
<p><strong>Enfeitado.</strong> Resgatava a ideia de janelas com figuras animalescas e da natureza, mas era mais focado em detalhes do que na óptica em si. Também tinha uma perspectiva plana da pintura, ao contrário do efeito de ilusão e distância retratado no estilo anterior.</p>
<p><strong>Intricado.</strong> Representação de pessoas em tamanho real, era a união dos três estilos em um só. Existia o uso de mármore, cenas naturalistas e grandes superfícies planas.</p>
<div class="nx-figs">
<figure class="nx-fig"><img src="assets/principia/noctes/salustio.webp" alt="Parede com blocos pintados e em relevo imitando placas de mármore amarelas, verdes e vermelhas" width="651" height="442" loading="lazy" decoding="async"><figcaption>Afresco em estilo incrustado, encontrado em Pompeia, na Casa de Salústio.</figcaption></figure>
<figure class="nx-fig"><img src="assets/principia/noctes/jardim-livia.webp" alt="Afresco de um jardim com árvores frutíferas, flores e pássaros sob um céu azul" width="650" height="420" loading="lazy" decoding="async"><figcaption>Afresco do jardim da Vila de Lívia, em Prima Porta.</figcaption></figure>
<figure class="nx-fig"><img src="assets/principia/noctes/farnesina.webp" alt="Parede vermelha pintada com colunas, um frontão e uma cena mitológica ao centro" width="600" height="656" loading="lazy" decoding="async"><figcaption>Afresco em estilo enfeitado, na Villa Farnesina, em Roma.</figcaption></figure>
<figure class="nx-fig"><img src="assets/principia/noctes/pavoes.webp" alt="Dois pavões pousados sobre candelabros, um de frente para o outro, com ramos entre eles" width="1280" height="1154" loading="lazy" decoding="async"><figcaption>Afresco dos pavões, encontrado em Pompeia e datado do século I d.C. A arte retrata dois pavões em candelabros ornamentados.</figcaption></figure>
</div>
<p>Os afrescos podiam representar muitas coisas, desde contar uma história a cenas do cotidiano e pinturas de pessoas importantes. Os donos de uma casa podiam pedir um retrato de si mesmos em um afresco. Havia cenas de rituais e ritos, intervenções divinas, histórias e até mesmo a prática sexual, como existem registros de um afresco em Pompeia retratando um prostíbulo.</p>
<h2>Como ler essa arte</h2>
<p>Quanto à leitura dessas artes, antes de tudo, Roma é um museu a céu aberto. A arte da cidade não se resume aos afrescos encontrados em paredes ou no teto de capelas: ela está na arquitetura, em vilas e termas, em monumentos e templos. Ela representava poder político, transmitia conhecimento religioso e status social. Era comum que famílias patrícias financiassem obras para demonstrar influência econômica. E essa é uma atividade fácil de ser identificada: quanto maior a letra assinada para o destinatário, maior a classe. Além dessas funções sociais, a arte também servia para ser contemplada.</p>
<p>Um importante traço da arte romana, tanto nos afrescos quanto nas esculturas, era o realismo. As linhas de expressão eram muito usadas, assim como a representação do corpo quase simétrico, conservando o real ao invés do que era belo. Os artistas procuravam representar a imagem do que viam da melhor forma possível, ao invés de se render à estética do que deveria ser perfeito. Por isso as estátuas romanas são tão ricas em detalhes.</p>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/escola-atenas.webp" alt="A Escola de Atenas: dezenas de filósofos reunidos sob uma grande arquitetura de arcos e abóbadas" width="1280" height="993" loading="lazy" decoding="async"><figcaption>A Escola de Atenas, afresco feito por Rafael no século XVI. A arte está nas paredes do Vaticano, mas foi inspirada na Roma Clássica e mostra como a arquitetura, a arte e a sociologia desse povo estavam enraizadas nos pensamentos dos filósofos.</figcaption></figure>
<h2>As esculturas</h2>
<p>Quanto às esculturas de Roma, elas são muito famosas pelo mundo todo. As figuras de pedra retratavam pessoas importantes, como imperadores e líderes, assim como os deuses. Elas podem ser vistas em praças, fontes, templos e muitos outros locais. As estátuas eram muito bem-feitas, com o intuito de passarem o ar de serem verdadeiramente reais. Elas contavam as histórias dos militares, transmitiam a cultura e a religião, além de cumprirem o papel social de glorificar figuras importantes. Esse tipo de arte também teve influência grega, mas criou suas próprias vertentes ao aderir à função coletiva e ao uso estatal.</p>
<p>Aliás, não só homens vivos eram esculpidos. Em casas de membros ricos, como em Pompeia, era comum terem o busto do ancestral da família, dando maior valor à linhagem. As estátuas também costumavam ser pintadas com cores fortes, ao contrário de como as vemos representadas atualmente. A cor foi se perdendo com o tempo, restando apenas a pedra esculpida.</p>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/augusto.webp" alt="Estátua de Augusto com couraça decorada em relevo e o braço direito erguido" width="1280" height="897" loading="lazy" decoding="async"><figcaption>Escultura de mármore de Augusto de Prima Porta, de cerca de 20 a.C. ao início do século I. Augusto foi o primeiro imperador, responsável pela influência de estátuas como uso de campanha acerca de seu poder, encomendando por volta de 70 estátuas para comemorar e consolidar seu mais novo cargo em Roma.</figcaption></figure>
<p>Um ótimo exemplo para demonstrar o cuidado dos escultores romanos com o traço realista é o busto do homem na primeira foto, feito de mármore e datado de meados do século I d.C. Os traços do rosto marcam a idade da pessoa retratada, mostrando com maior riqueza a preocupação dos artistas em replicarem a realidade.</p>
<p>O segundo busto retrata uma mulher idosa (<em>Marble head of an elderly woman</em>). Acredita-se que foi esculpido no final da República romana. A mecha volumosa sobre a testa indica que provavelmente ela era uma mulher da elite. Já a terceira imagem é o altar funerário de Cominia Tyche, do período trajano. Foi encomendado pelo marido, Lucius Festus.</p>
<div class="nx-figs nx-figs--3">
<figure class="nx-fig"><img src="assets/principia/noctes/busto-homem.webp" alt="Busto de mármore de um homem idoso e calvo, com rugas marcadas" width="900" height="1200" loading="lazy" decoding="async"><figcaption>Busto de um homem, meados do século I d.C.</figcaption></figure>
<figure class="nx-fig"><img src="assets/principia/noctes/busto-mulher.webp" alt="Cabeça de mármore de uma mulher com uma mecha volumosa sobre a testa" width="900" height="1200" loading="lazy" decoding="async"><figcaption>Cabeça de uma mulher idosa, final da República.</figcaption></figure>
<figure class="nx-fig"><img src="assets/principia/noctes/cominia-tyche.webp" alt="Altar funerário com o busto de uma mulher de penteado alto e cacheado sobre uma inscrição em latim" width="900" height="1200" loading="lazy" decoding="async"><figcaption>Altar funerário de Cominia Tyche.</figcaption></figure>
</div>
<figure class="nx-fig"><img src="assets/principia/noctes/coluna-trajano.webp" alt="Parte inferior da Coluna de Trajano, com a faixa de relevos subindo em espiral" width="853" height="1280" loading="lazy" decoding="async"><figcaption>A Coluna de Trajano.</figcaption></figure>
<p>A Coluna de Trajano é datada do ano 110 d.C. Foi encomendada por Trajano após a tomada da Dácia. A coluna tem mais de trinta metros de altura, foi o túmulo do imperador e conta a narrativa da conquista dos romanos, trazendo traços militares como barcos, tropas e fortificações.</p>
<h2>A arquitetura dos templos</h2>
<p>Os templos romanos eram construídos para serem vistos principalmente pela frente, onde sua estrutura era mais rica em detalhes, com texturas, profundidade e desníveis. Sua fundação era elevada, destacando a obra do terreno ao redor. A escadaria central revelava a entrada e a saída, além de possuir muitas colunas no eixo frontal, que eram construídas mais por senso estético do que por necessidade de sustentar as vigas.</p>
<p>Já o interior do templo era composto por uma sala central com a escultura da divindade e um altar para os ritos, e alguns templos ainda possuíam subdivisões para rituais e oferendas. O material geralmente usado para construir esses edifícios era o mármore, a pedra e o concreto romano, que aliás até hoje não teve sua fórmula 100% descoberta. A receita se perdeu com o tempo e o que temos hoje são puras tentativas de réplicas do concreto romano.</p>
<h2>Dórico, jônico e coríntio</h2>
<figure class="nx-fig"><img src="assets/principia/noctes/portunus.webp" alt="Templo retangular com colunas jônicas, frontão triangular e escadaria na frente" width="1280" height="1216" loading="lazy" decoding="async"><figcaption>Templo de Portunus, em Rione Ripa, Roma. Seu modelo de construção segue a ordem jônica e seu formato é retangular. Erguido entre os séculos V e III a.C.</figcaption></figure>
<p>O que é a ordem ou o estilo jônico? Na Antiguidade existiam três modelos de construção de pilares e frontões muito utilizados: o jônico, o coríntio e o dórico. A ordem era a definição do visual da estrutura, em qual tipo de modelo as colunas seriam construídas, para que os construtores seguissem um padrão estético único em toda a obra. Isso significa que um prédio só poderia ser construído usando um único padrão de ordem? Não, era até comum que combinassem os estilos, como aconteceu no exterior do Coliseu: seus andares são feitos na ordem dórica, jônica e coríntia, um sobre o outro.</p>
<p>Os três estilos diferem em proporção e acabamento de uma coluna, além do capitel (parte superior das colunas). A ordem <strong>dórica</strong> surgiu primeiro, no século VII a.C. Caracteriza-se por ter colunas mais resistentes e grandes, além de ser mais simples visualmente em comparação às demais. As colunas eram ligadas diretamente ao chão e não tinham elementos decorativos. O capitel também não apresenta decoração. Esse estilo valoriza a proporção e a simplicidade.</p>
<p>O <strong>jônico</strong> veio logo depois, trazendo características mais delicadas e ornamentais. Suas colunas são mais altas e finas e são reconhecidas principalmente pelo detalhe em espiral no capitel, chamado de voluta. É um estilo que serve para trazer harmonia e beleza à construção.</p>
<p>O último que surgiu foi o <strong>coríntio</strong>. É o mais rico em detalhes dos três, e suas colunas costumam ser altas e belas. Seu capitel é bastante decorado, com desenhos que parecem folhas, ondas ou qualquer outro tipo de traço elaborado que o arquiteto queira.</p>
<h2>Templos redondos</h2>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/hercules.webp" alt="Templo circular de mármore cercado por colunas coríntias, com telhado de telhas" width="1024" height="682" loading="lazy" decoding="async"><figcaption>Templo de Hércules Victor.</figcaption></figure>
<p>Em formato circular, o templo de Hércules Victor se localiza próximo ao templo de Portunus, em Rione Ripa. O relato mais recente é de que ele foi construído em 146 a.C., pelo cônsul Lucius Mummius Achaicus.</p>
<p>O Templo de Vesta é comumente confundido com o de Hércules, por ambos terem um formato circular. Ele passou por algumas reconstruções, a primeira após o incêndio de 191 d.C. e a segunda em sua parcial reconstrução no século XX. Em seu interior, as virgens vestais guardam o fogo sagrado.</p>
<div class="nx-figs">
<figure class="nx-fig"><img src="assets/principia/noctes/vesta.webp" alt="Ruína do Templo de Vesta no Fórum, com parte da parede curva e quatro colunas de pé" width="800" height="1213" loading="lazy" decoding="async"><figcaption>Templo de Vesta, no Fórum Romano.</figcaption></figure>
<figure class="nx-fig"><img src="assets/principia/noctes/vesta-tivoli.webp" alt="Templo circular iluminado à noite, com colunas coríntias e parede de pedra" width="800" height="1067" loading="lazy" decoding="async"><figcaption>O templo circular de Tivoli, também chamado de Templo de Vesta.</figcaption></figure>
</div>
<p>O Panteão tem esse nome, apesar de alguns estudiosos acreditarem que era apenas um apelido e que o verdadeiro nome do templo se perdeu com o tempo. É um dos mais importantes templos de Roma e foi construído em formato de domo, ou seja, circular, trazendo uma estrutura diferente dos demais templos romanos. Foi encomendado por Marco Vipsânio Agripa, um general e também arquiteto, que foi responsável pela construção dessa e de muitas outras construções romanas, como os aquedutos.</p>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/panteao.webp" alt="Fachada do Panteão, com colunas, frontão e a inscrição com o nome de Agripa" width="1280" height="790" loading="lazy" decoding="async"><figcaption>O Panteão, em Roma, com o nome de Agripa na fachada.</figcaption></figure>`,
      fontes: [
        { grupo: 'Afrescos', itens: [
          ['Walks Inside Rome, história da arte romana', 'https://www.walksinsiderome.com/pt/blog/roman-art-history-basics/'],
          ['Archtrends, afresco', 'https://blog.archtrends.com/afresco/amp/'],
          ['Digital Maps of the Ancient World, estilos de pintura', 'https://digitalmapsoftheancientworld.com/ancient-art/roman-art/roman-frescoes/']
        ] },
        { grupo: 'Esculturas e templos', itens: [
          ['Cultura Genial, arte romana e esculturas', 'https://www.culturagenial.com/arte-romana-explicada/'],
          ['Estratégia Vestibulares, escultura na Roma Antiga', 'https://vestibulares.estrategia.com/portal/materias/artes/escultura-na-roma-antiga/'],
          ['Study.com, concreto romano e estrutura de templos', 'https://study.com/academy/lesson/the-roman-temple-architecture-parts-facts.html']
        ] }
      ]
    },
    {
      id: 'heranca-musical',
      titulo: 'Música e Roma',
      subtitulo: 'A Hora da Estrela, episódio 1',
      pesquisa: 'Felicity Delyon Leclerc',
      tags: ['Cultura & sociedade', 'Cotidiano'],
      resumo: 'Os instrumentos, de que eram feitos, como os teatros levavam o som até a última fila e o que a música dizia sobre quem a tocava.',
      html: `
<p>Olá, ouvintes e leitores. Bem-vindos ao podcast A Hora da Estrela. Não, não tem nada a ver com o livro da Clarice Lispector, eu só achei que o nome combinava comigo e decidi usar. Viva o livre-arbítrio, eba. O assunto do primeiro episódio é a herança musical de Roma. Aqui vamos abordar quais eram os instrumentos mais usados, de que eram feitos, a importância da música, dentre outros tópicos. Espero que gostem!</p>
<p>Masss antessss vou me apresentar. A garota que vos fala é ninguém mais, ninguém menos do que eu, Felicity Delyon, da Primeira Coorte. Se quiserem opinar sobre os assuntos aqui tratados ou para os próximos episódios, eu estou aberta a ideias no iMessage ou na Acta, vou postar atualizações por lá.</p>
<p>Declaro dada a largada do primeiro episódio: qual a herança musical de Roma?</p>
<h2>A música em Roma</h2>
<figure class="nx-fig"><img src="assets/principia/noctes/tibia.webp" alt="Afresco de uma mulher sentada tocando duas tíbias ao mesmo tempo" width="640" height="480" loading="lazy" decoding="async"><figcaption>Afresco de uma mulher tocando a tíbia, sempre em par.</figcaption></figure>
<p>A música foi, e ainda é, uma atividade importante em Roma. Ela é usada em atividades religiosas, no cotidiano, na economia e até mesmo na política. As primeiras apresentações aconteceram com objetivo religioso e popular, através de cantos fúnebres, de glorificação e versos satíricos.</p>
<p>A música, assim como outras áreas do sistema romano, teve forte influência grega, mas não de forma positiva. Os gregos viam na música uma forma de representação da harmonia universal, entre a filosofia e a sociologia, o divino e o carnal. Quando essas danças e músicas gregas chegaram a Roma, essa concepção não foi muito bem recebida. Para os romanos, o que passou a ganhar maior valor nas apresentações artísticas não foi o contexto que as letras e a sinfonia carregavam, e sim a habilidade do músico. Uma das apresentações mais comuns para os romanos era a pantomima, uma forma de representação de uma história com trilha sonora de sopro e percussão. O dançarino ficava mascarado enquanto dançava e mostrava a história.</p>
<p>Roma não era rica apenas em arquitetura e economia, mas também em cultura. Existia grande incentivo às práticas artísticas, e suas festividades atraíam diversos músicos e cantores.</p>
<h2>Os instrumentos</h2>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/instrumentos.webp" alt="Colagem com tíbia, címbalo, buccina, cornu, hydraulis, cítara e lira, cada um com uma etiqueta" width="600" height="407" loading="lazy" decoding="async"><figcaption>Alguns dos instrumentos do episódio.</figcaption></figure>
<p><strong>Tíbia.</strong> Instrumento de sopro feito de madeira, semelhante à flauta, com tubos pequenos e anéis que circulavam sua estrutura. Era tocada sempre em pares e seus usos eram variados, indo de lutas de boxe a casamentos. Também carregava teor mítico, com lendas de que sua melodia afastava espíritos malignos e trazia o bem.</p>
<p><strong>Buccina.</strong> Semelhante a uma trombeta, também era um instrumento de sopro e possuía diversos formatos; sua utilidade também variava. Poderia ter uma forma curvada, quando era feita de conchas ou chifres de estrutura preservada, que gerava maior repercussão do som e também era conveniente para a boca do músico. Também tinha uma forma reta, quando não era feita de conchas e sim de metal ou madeira. Ela era usada no exército romano para anunciar vigílias diurnas e noturnas e em funerais e festas.</p>
<p><strong>Cítara.</strong> Instrumento de corda, em que as cordas estão dispostas sobre uma caixa de ressonância. Era grande e sofisticada, atuando em cerimônias e apresentações públicas. Tinha cerca de doze cordas e era tocada com palheta, enquanto a outra mão abafava o som das cordas que não deveriam ser tocadas.</p>
<p><strong>Cornu.</strong> Às vezes era confundido com a buccina, mas era maior do que ela e servia para anunciar ordens de batalha. Também era feito de um material diferente, o bronze.</p>
<p><strong>Cymbalum.</strong> O címbalo era um instrumento muito diferente, usado para cultuar Juno, Baco e Cibele. Tinha forma de duas semiesferas que causavam barulho ao serem percutidas uma contra a outra.</p>
<p><strong>Sambuca.</strong> Um tipo de harpa, possuía o formato clássico e o formato triangular.</p>
<p><strong>Hydraulis.</strong> Foi o primeiro instrumento de teclado e usava a física da água para manter a pressão nos tubos. Para funcionar, precisava-se de um ou dois operários. O som saía quando as teclas eram pressionadas, fazendo o ar sair pelos tubos de bronze de diferentes tamanhos, causando diferentes notas musicais. A água fornecia o ar em constante compressão para manter a continuidade do som.</p>
<p><strong>Tuba.</strong> A tuba romana era semelhante a um trompete, ou seja, era um instrumento de sopro e geralmente feito de bronze. Era muito utilizada pelo exército para sinalização, festas e jogos.</p>
<p><strong>Lira.</strong> Um instrumento de corda composto por uma caixa de ressonância, dois braços laterais e uma barra transversal que segurava as cordas. Geralmente tem de seis a oito cordas e era dedilhada com os dedos. As liras eram muito usadas em festas, apresentações, banquetes e rituais.</p>
<h2>Organologia romana</h2>
<p>Os instrumentos em Roma não eram organizados da mesma forma que no sistema fechado de Hornbostel–Sachs. Eu sei, o nome é difícil e parece de gente intelectual. Mas então, Felicity, o que isso significa? Significa que os romanos não separavam seus instrumentos pela forma física como eles faziam sons, e sim por meio da função social que o instrumento exercia e da sua família acústica herdada. Temos então quatro grandes grupos:</p>
<p><strong>Uso militar e cívico.</strong> Também chamados de aerofones, por serem instrumentos de sopro. Eram feitos de metais com longo alcance e grande potência sonora para anunciações e marchas. Temos como exemplo a tuba, o cornu e a tíbia.</p>
<p><strong>Para prestígio e poesia.</strong> Recebiam o nome de cordofones também; eram instrumentos de corda e seu uso era ligado à cultura e à educação dos cidadãos. Muito usados em poesias, festas e apresentações. A lira, a cítara e o barbiton são exemplos dessa categoria.</p>
<p><strong>Uso ritual e religioso.</strong> Instrumentos para a adoração, o culto e o teatro popular. Comumente chamados de idiofones e membranofones, pois também eram instrumentos de percussão, como por exemplo o tympanum e o cymbalum.</p>
<p><strong>De espetáculo.</strong> Representados por instrumentos novos e revolucionários, feitos para atrair grandes plateias e estar no meio de arenas como o Coliseu. Para causar tal efeito, é esperado que eles tivessem uma alta repercussão do som. O principal exemplo é o hydraulis.</p>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/boscoreale.webp" alt="Afresco de uma mulher sentada com uma cítara dourada, com uma menina de pé atrás da cadeira" width="1280" height="1253" loading="lazy" decoding="async"><figcaption>Mulher tocando uma cítara, instrumento de corda pertencente à classificação de prestígio e poesia. O afresco fazia parte de uma enorme coleção localizada na sala de recepção da vila de Públio Fannio Sinistor, em Boscoreale. Ela fica próxima a Pompeia e, assim como a cidade, também foi coberta durante a erupção.</figcaption></figure>
<h2>Música e arquitetura</h2>
<p>Devo lembrar a todos que naquela época não existiam os microfones, que permitem que a nossa voz alcance maiores distâncias. Eu particularmente não sei o que seria de mim em um show sem um microfone, mesmo que os meus shows só tenham... umas treze pessoas no máximo. Enfim, os romanos são inteligentes: eles projetaram teatros e arenas de forma que a voz do artista tivesse maior repercussão e pudesse alcançar todos da plateia com maior facilidade em um ambiente aberto. A maioria dos teatros passou a ser construída em encostas e, caso o terreno não possuísse uma inclinação que valorizasse o som, os engenheiros amontoavam terra e só depois construíam as arquibancadas por cima.</p>
<p>Aliás, o que diferenciava o teatro romano do grego era que os romanos tinham um palco elevado onde os artistas se apresentavam, e geralmente eram fixos. A cultura do circo e dos bobos da corte, que se iniciou durante esse período, trouxe os palcos temporários, que poderiam ser feitos e desfeitos. Nas apresentações, o público também assistia ao espetáculo sentado em um semicírculo, melhorando a acústica.</p>
<h2>Materiais musicais</h2>
<p>Essa parte dos meus estudos eu confesso não ter gostado muito, mesmo já ciente de que os objetos eram feitos assim. Durante a Roma Antiga, as cordas dos cordofones eram feitas do intestino de animais de pasto, como cabras e ovelhas, que eram limpos e passavam por processos como torção e secagem. As fibras e crinas de cavalos também eram usadas, mas não em tão grande quantidade quanto o material animal. Creio que por serem menos resistentes à elasticidade. Em instrumentos de sopro e corda, a cana era muito usada para criar as palhetas, além da madeira de buxo e de bordo, que eram resistentes e não rachavam com a umidade. As caixas de ressonância eram feitas de casco de tartaruga... ou madeira, só. Outros instrumentos usavam couro de boi, como o tympanum, um tipo de tambor.</p>
<p>Bronze e cobre eram os principais metais para a criação de instrumentos militares; já a prata e o ouro eram pouco usados, devido à dificuldade em encontrá-los. Por isso eram usados em detalhes decorativos e como símbolo de prestígio.</p>
<figure class="nx-fig nx-fig--larga"><img src="assets/principia/noctes/musicos.webp" alt="Mosaico com quatro figuras mascaradas: uma toca tíbia, outra címbalos e outra um grande pandeiro" width="1280" height="894" loading="lazy" decoding="async"><figcaption>Representação de uma peça, visto que os retratados estão usando máscaras teatrais e de comédia. Os instrumentos presentes no mosaico são címbalos, pandeiro e tíbia. Século I a.C.</figcaption></figure>
<h2>Música e identidade social</h2>
<p>Esse é meu tópico preferido: a música como instrumento para criação de identidade. O que seria mais verdadeiro, além das nossas próprias ações, que revelam quem somos de verdade, do que colocar nossos sentimentos em uma canção? Ou às vezes colocar os sentimentos de outra pessoa em uma letra de forma que consiga tocar o coração de outra. Desde o início dos tempos a música atua como ponte entre o físico e o imaterial, o que pode ser sentido e o que pode ser tocado. E não só emociona as pessoas como também coage. Muitos foram os líderes que usaram da arte para espalhar suas campanhas, seja através do marketing, de paródias ou de tradições que são passadas oralmente até hoje.</p>
<p>Como sabemos, os romanos são um povo unido: a música ajuda a preservar essa identidade e a conduzir suas tradições. Nos diferentes grupos sociais, ela também serve para revelar insatisfações, ser a resistência e conduzir massas, possuindo uma função muito além do entretenimento. E, apesar de Roma nunca ter criado um grande número de músicos como outros povos do Mediterrâneo, ela criou algo muito mais valioso: conexões. As diversas estradas não apenas levavam mercadorias, eram círculos de transição para instrumentos, artistas e diversas trilhas sonoras. A música estava presente em diversos contextos sociais: em apresentações, passeios, jogos públicos, cultos religiosos, declarações e no exército também.</p>
<p>O legado que deixaram foram as condições de transmissão. Em um mundo menos tecnológico que o atual, sem rede de Wi-Fi – depois que fui apresentada ao celular, acredito que seria difícil viver naquela época – ou qualquer outro meio de transmissão de rápido e fácil acesso, a cultura musical deveria ter demorado mais tempo para ser espalhada na região. Mas as estruturas criadas pelos romanos facilitaram em anos a difusão da música, através de suas cidades, estradas, cultos e exércitos.</p>`,
      fontes: [
        { grupo: 'Instrumentos', itens: [
          ['ClipArt ETC, instrumentos musicais da Roma Antiga', 'https://etc.usf.edu/clipart/galleries/239-ancient-roman-musical-instruments'],
          ['Museu Arqueológico Nacional de Nápoles, sobre metais', 'https://www.museoarcheologiconapoli.it/'],
          ['Universidade de Kent, réplicas modernas de instrumentos romanos', 'https://kar.kent.ac.uk/id/document/3225822']
        ] },
        { grupo: 'Música, teatros e legado', itens: [
          ['Viagem Itália, música e dança no Império Romano', 'https://viagemitalia.com/musica-danca-no-imperio-romano/'],
          ['Britannica, arquitetura dos primeiros teatros e auditórios romanos', 'https://www.britannica.com/art/theater-building/Stage-design'],
          ['Guitar Trainer Academy, legado musical de Roma', 'https://www.guitartrainer.academy/pt/blog/history/prehistory-ancient-world/ancient-rome']
        ] }
      ]
    },
    {
      id: 'salios',
      titulo: 'Os Sálios e a dança em Roma',
      subtitulo: 'Os dançarinos-sacerdotes que Roma levava a sério',
      pesquisa: 'Carolina Pereira',
      tags: ['Cultura & sociedade', 'Religião & culto'],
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
