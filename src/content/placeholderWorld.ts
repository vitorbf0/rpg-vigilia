import type { WorldBundle } from './schema';

/**
 * Conteúdo provisório da Fase 0. Nada aqui deve ser tratado como cânone final:
 * o mundo será substituído por pacotes autorais versionados.
 */
export const placeholderWorldBundle = {
  mundo: {
    manifesto: {
      id: 'vale-da-cinza',
      versao: '0.2.2',
      titulo: 'Vale da Cinza',
      subtitulo: 'O inverno acabou. A cinza ficou.',
      idioma: 'pt-BR',
      status: 'placeholder',
      sinopse:
        'Um vale de minas exauridas onde o sino da escavação ainda toca antes do amanhecer. Ninguém pergunta quem o faz soar; perguntar custa caro.',
      tom: {
        genero: 'fantasia sombria',
        diretrizes:
          'Prosa contida, sensorial e fria, com humor seco. Consequências pesam mais do que discursos heroicos. O sobrenatural é sugerido antes de ser explicado.',
        limites: ['Sem conteúdo sexual explícito.', 'Violência sugerida e contida, sem tortura detalhada.'],
      },
      regrasCompativeis: ['d20-medio'],
    },
    lore: [
      {
        id: 'o-sino-da-mina',
        titulo: 'O sino da mina',
        texto:
          'Toda noite, uma hora antes do amanhecer, o sino de bronze da Mina Selada toca três vezes. A última pessoa que desceu para ver quem tocava não voltou para contar; o sino, desde então, às vezes toca quatro.',
      },
      {
        id: 'o-dizimo-de-cinza',
        titulo: 'O dízimo de cinza',
        texto:
          'As famílias do vale pagam um dízimo que ninguém explica: às vezes em prata, às vezes em mantimentos, às vezes em silêncio. Quem deixa de pagar recebe uma visita educada.',
      },
    ],
    locais: [
      {
        id: 'taberna-corvo-torto',
        nome: 'A Taberna do Corvo Torto',
        descricao:
          'Madeira escura, fogo baixo e cheiro de cerveja azeda. É o único lugar do vale onde ricos e mineiros ainda dividem o mesmo ar.',
        conexoes: ['caminho-da-cinza'],
        npcsPresentes: ['odila-varga'],
      },
      {
        id: 'caminho-da-cinza',
        nome: 'Caminho da Cinza',
        descricao:
          'A estrada de terra cinzenta que sobe do porto até a boca da mina. À noite, os lampiões de óleo somem antes da metade do caminho.',
        conexoes: ['taberna-corvo-torto', 'mina-selada'],
        npcsPresentes: [],
      },
      {
        id: 'mina-selada',
        nome: 'A Mina Selada',
        descricao:
          'Uma boca de escavação escorada com vigas tortas. Sobre a entrada, um sino de bronze range pendurado num arco de ferro, embora ninguém admita tê-lo instalado.',
        conexoes: ['caminho-da-cinza'],
        npcsPresentes: [],
      },
    ],
    npcs: [
      {
        id: 'odila-varga',
        nome: 'Odila Varga',
        papel: 'Taverneira do Corvo Torto',
        descricao:
          'Mulher de meia-idade, mãos marcadas de lavar canecas e um olhar que já enterrou mais conversas do que o cemitério local.',
        maneira: 'Fala baixo, respostas curtas, ironia seca. Nunca repete uma pergunta de graça.',
        objetivo: 'Manter a taverna aberta e a filha longe da mina.',
        segredo:
          'Sabe quem comprou o silêncio dos mineiros e paga uma parte desse silêncio em troca de proteção.',
      },
      {
        id: 'breno-cao-magro',
        nome: 'Breno Cão-Magro',
        papel: 'Batedor e contrabandista',
        descricao:
          'Homem magro, casaco grande demais e botas boas demais para quem diz não ter dinheiro.',
        maneira: 'Rápido no sorriso, lento para entregar o que sabe. Mede cada frase antes de falar.',
        objetivo: 'Vender uma rota segura para fora do vale antes que o inverno feche a estrada.',
        segredo:
          'Desceu à Mina Selada depois que ela foi selada — e voltou com uma chave que não deveria existir.',
      },
    ],
    faccoes: [
      {
        id: 'casa-do-dizimo',
        nome: 'A Casa do Dízimo',
        descricao:
          'Os cobradores do dízimo de cinza. Não usam uniforme nem nome: deixam uma marca de cinza nas portas que visitam.',
      },
    ],
    itens: [
      {
        id: 'moeda-de-prata-fria',
        nome: 'Moeda de prata fria',
        tipo: 'curiosidade',
        descricao: 'Uma moeda de prata que nunca esquenta na mão, por mais tempo que fique fechada nela.',
      },
      {
        id: 'mapa-rasgado-do-porto',
        nome: 'Mapa rasgado do porto',
        tipo: 'documento',
        descricao: 'Metade de um mapa do cais, com uma anotação a carvão: “não desça depois do terceiro sino”.',
      },
      {
        id: 'espada-curta',
        nome: 'Espada curta',
        tipo: 'arma',
        descricao: 'Lâmina curta e equilibrada, comum entre quem viaja leve e espera problemas de perto.',
      },
      {
        id: 'escudo-de-madeira',
        nome: 'Escudo de madeira',
        tipo: 'escudo',
        descricao: 'Escudo redondo de tábuas reforçadas com um aro de ferro bruto e gasto.',
      },
      {
        id: 'manto-de-viagem',
        nome: 'Manto de viagem',
        tipo: 'vestimenta',
        descricao: 'Manto grosso de lã escura, bom contra chuva, vento e olhares indiscretos.',
      },
      {
        id: 'arco-curto',
        nome: 'Arco curto',
        tipo: 'arma',
        descricao: 'Arco simples de madeira flexível, leve o bastante para estradas longas e pouco abrigo.',
      },
      {
        id: 'cajado-de-cinza',
        nome: 'Cajado de cinza',
        tipo: 'arma',
        descricao: 'Cajado de madeira acinzentada, marcado por entalhes de estudo e uso constante.',
      },
      {
        id: 'adaga',
        nome: 'Adaga',
        tipo: 'arma',
        descricao: 'Faca curta de cabo enrolado em couro, fácil de esconder na bota ou na manga.',
      },
      {
        id: 'maca-simples',
        nome: 'Maça simples',
        tipo: 'arma',
        descricao: 'Maça de cabeça de ferro simples, sem brasão nem promessa, feita para durar.',
      },
      {
        id: 'emblema-de-ferro',
        nome: 'Emblema de ferro',
        tipo: 'símbolo',
        descricao: 'Pequeno emblema de ferro gasto, pendurado numa corrente curta que já foi polida.',
      },
    ],
    classesBase: [
      {
        id: 'guerreiro',
        nome: 'Guerreiro',
        papel: 'Linha de frente',
        descricao: 'Resolve problemas com aço, peso e uma teimosia bem calibrada.',
        forte: 'Aguenta golpes de frente, protege companheiros com o escudo e resolve confrontos diretos com Força.',
        fraco: 'Pouco preparo para magia, furtividade e conversas delicadas; depende de equipamento ao alcance.',
        status: 'draft',
        mecanica: {
          atributoChave: 'for',
          pvInicial: 24,
          pvPorNivel: 6,
          defesaBase: 13,
          proficiencia: 2,
          periciasObrigatorias: ['atletismo', 'intimidacao'],
          escolhaPericias: {
            quantidade: 2,
            opcoes: ['acrobacia', 'percepcao', 'persuasao', 'sobrevivencia'],
          },
          equipamentoInicial: ['espada-curta', 'escudo-de-madeira', 'manto-de-viagem'],
          habilidades: [
            {
              id: 'postura-de-escudo',
              nome: 'Postura de Escudo',
              descricao:
                'Habilidade provisória de nível 1: sustenta a linha com o escudo e protege quem está ao lado. Ainda sem efeito mecânico; será detalhada na Fase 3.',
              nivel: 1,
            },
          ],
        },
      },
      {
        id: 'batedor',
        nome: 'Batedor',
        papel: 'Exploração e precisão',
        descricao: 'Lê pegadas, abre fechaduras e sabe quando a melhor escolha é não ser visto.',
        forte: 'Move-se sem ser notado, lê rastros e age primeiro com Destreza e visão do terreno.',
        fraco: 'Aguenta poucos golpes diretos e tem dificuldade em confrontos abertos contra grupos.',
        status: 'draft',
        mecanica: {
          atributoChave: 'des',
          pvInicial: 20,
          pvPorNivel: 5,
          defesaBase: 11,
          proficiencia: 2,
          periciasObrigatorias: ['percepcao', 'furtividade'],
          escolhaPericias: {
            quantidade: 2,
            opcoes: ['acrobacia', 'atletismo', 'investigacao', 'sobrevivencia'],
          },
          equipamentoInicial: ['espada-curta', 'arco-curto', 'manto-de-viagem', 'mapa-rasgado-do-porto'],
          habilidades: [
            {
              id: 'olho-no-rastro',
              nome: 'Olho no Rastro',
              descricao:
                'Habilidade provisória de nível 1: lê pegadas e sinais de passagem antes que a trilha esfrie. Ainda sem efeito mecânico; será detalhada na Fase 3.',
              nivel: 1,
            },
          ],
        },
      },
      {
        id: 'conjurador',
        nome: 'Conjurador',
        papel: 'Arcano',
        descricao: 'Estuda o que a mina deixou para trás e paga por cada resposta com um pouco de si.',
        forte: 'Interpreta sinais arcanos e encontra respostas onde outros só veem cinza, usando Inteligência.',
        fraco: 'Frágil em combate corpo a corpo e depende de tempo e calma para raciocinar.',
        status: 'draft',
        mecanica: {
          atributoChave: 'int',
          pvInicial: 16,
          pvPorNivel: 4,
          defesaBase: 10,
          proficiencia: 2,
          periciasObrigatorias: ['arcanismo', 'investigacao'],
          escolhaPericias: {
            quantidade: 2,
            opcoes: ['enganacao', 'percepcao', 'persuasao', 'sobrevivencia'],
          },
          equipamentoInicial: ['cajado-de-cinza', 'adaga', 'manto-de-viagem'],
          habilidades: [
            {
              id: 'leitura-de-cinzas',
              nome: 'Leitura de Cinzas',
              descricao:
                'Habilidade provisória de nível 1: interpreta resíduos de magia e marcas deixadas pelo que passou. Ainda sem efeito mecânico; será detalhada na Fase 3.',
              nivel: 1,
            },
          ],
        },
      },
      {
        id: 'sacerdote',
        nome: 'Sacerdote',
        papel: 'Fé e amparo',
        descricao: 'Ouves promessas que ninguém mais quer ouvir e devolve fôlego a quem ainda pode lutar.',
        forte: 'Sustenta a esperança do grupo, escuta promessas e resiste a pressões com Sabedoria.',
        fraco: 'Evita mentiras e subterfúgios; em conflitos diretos, costuma demorar para agir.',
        status: 'draft',
        mecanica: {
          atributoChave: 'sab',
          pvInicial: 18,
          pvPorNivel: 5,
          defesaBase: 12,
          proficiencia: 2,
          periciasObrigatorias: ['persuasao', 'percepcao'],
          escolhaPericias: {
            quantidade: 2,
            opcoes: ['atletismo', 'intimidacao', 'investigacao', 'sobrevivencia'],
          },
          equipamentoInicial: ['maca-simples', 'escudo-de-madeira', 'emblema-de-ferro'],
          habilidades: [
            {
              id: 'palavra-de-amparo',
              nome: 'Palavra de Amparo',
              descricao:
                'Habilidade provisória de nível 1: oferece conforto e firmeza a quem perdeu o rumo. Ainda sem efeito mecânico; será detalhada na Fase 3.',
              nivel: 1,
            },
          ],
        },
      },
    ],
  },
  aventuras: [
    {
      id: 'o-dizimo-de-cinza',
      mundoId: 'vale-da-cinza',
      versao: '0.2.0',
      titulo: 'O Dízimo de Cinza',
      status: 'placeholder',
      premissa:
        'Você chega ao vale com uma dívida pequena e um nome que não abre portas. O sino da mina está tocando antes da hora — e Odila Varga parece saber exatamente por quê.',
      abertura: [
        'A chuva bate no telhado de ardósia como unhas impacientes. Dentro da Taberna do Corvo Torto, o fogo resiste mais por teimosia do que por lenha; o ar cheira a cerveja azeda, sebo e ferro molhado.',
        'Atrás do balcão, Odila Varga limpa um copo que já está seco. Ela não levanta os olhos quando você se aproxima. Lá fora, muito longe, o sino da mina range uma vez — embora faltem horas para o amanhecer.',
      ],
      sugestoesIniciais: [
        {
          rotulo: 'Persuasão',
          acao: 'Pergunto a Odila, sem pressa, quem está pagando para ninguém falar da mina.',
        },
        {
          rotulo: 'Percepção',
          acao: 'Observo o salão e procuro quem esteja prestando atenção em mim.',
        },
        {
          rotulo: 'Sem teste',
          acao: 'Deixo uma moeda de prata no balcão e espero a reação dela.',
        },
      ],
      missoes: [
        {
          id: 'o-dizimo-de-cinza',
          titulo: 'O Dízimo de Cinza',
          resumo:
            'Descobrir por que o sino da Mina Selada toca antes do amanhecer — e quem lucra com o silêncio do vale.',
          estagios: [
            {
              id: 'prologo',
              titulo: 'O que se diz no balcão',
              objetivo: 'Puxar conversa com Odila e perceber o que os clientes evitam comentar.',
              conclusao: ['flag:ouviu-fofoca-do-porto', 'flag:viu-moeda-de-prata'],
            },
            {
              id: 'primeira-pista',
              titulo: 'A chave que não deveria existir',
              objetivo: 'Descobrir com quem Breno Cão-Magro negociaria a rota até a mina.',
              conclusao: ['flag:falou-com-breno'],
            },
            {
              id: 'escolha',
              titulo: 'O preço do silêncio',
              objetivo: 'Decidir se o sino será silenciado, vendido ou ouvido até o fim.',
              conclusao: ['flag:desceu-a-mina'],
            },
          ],
          recompensas: ['Acesso à Mina Selada', 'Uma dívida de Odila'],
        },
      ],
      encontros: [
        {
          id: 'sombras-no-caminho',
          titulo: 'Sombras no Caminho da Cinza',
          descricao:
            'Dois vultos de capuz cinza bloqueiam a estrada acima da última curva. Um deles carrega um saco que tilinta como prata.',
          criaturas: ['batedor-do-dizimo', 'batedor-do-dizimo'],
        },
      ],
    },
  ],
  expansoes: [],
} satisfies WorldBundle;

export const placeholderWorld = placeholderWorldBundle.mundo;
export const placeholderAdventure = placeholderWorldBundle.aventuras[0]!;

export const placeholderNpcById = Object.fromEntries(
  placeholderWorld.npcs.map((npc) => [npc.id, npc]),
);

export const openingNpcNames = ['Odila Varga', 'Breno Cão-Magro'] as const;
