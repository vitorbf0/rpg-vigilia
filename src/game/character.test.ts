import { describe, expect, it } from 'vitest';
import { placeholderAdventure, placeholderWorld } from '../content/placeholderWorld';
import { criarEstadoInicial } from './campaign';
import {
  ARRAY_PADRAO_ATRIBUTOS,
  COMPANHEIRO_TIPOS,
  GENEROS_PERSONAGEM,
  LIMITE_APARENCIA,
  LIMITE_DESCRICAO_COMPANHEIRO,
  LIMITE_HISTORIA,
  LIMITE_ITEM_NARRATIVO_CLASSE,
  LIMITE_TEXTO_CLASSE_PERSONALIZADA,
  MAX_ITENS_NARRATIVOS_CLASSE,
  characterSheetSchema,
  criarFicha,
  distribuirAtributosAutomaticamente,
  gerarClassePersonalizada,
  permutarAtributoNoArray,
  rascunhoViajante,
  rascunhoVazio,
  validarRascunho,
  validarTextoClassePersonalizada,
  type RascunhoPersonagem,
} from './character';
import { criarRulesetD20Medio } from './rules';

const CLASSES = placeholderWorld.classesBase;

function rascunhoGuerreiro(overrides: Partial<RascunhoPersonagem> = {}): RascunhoPersonagem {
  return {
    ...rascunhoViajante(),
    nome: 'Bruna',
    genero: 'mulher',
    origem: 'Vale da Cinza',
    classeId: 'guerreiro',
    atributos: { for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 },
    periciasEscolhidas: ['acrobacia', 'percepcao'],
    ...overrides,
  };
}

describe('criação de personagem — validação', () => {
  it('expõe o array padrão e um rascunho vazio com origem padrão e campos narrativos neutros', () => {
    expect(ARRAY_PADRAO_ATRIBUTOS).toEqual([15, 14, 13, 12, 10, 8]);
    const vazio = rascunhoVazio();
    expect(vazio).toMatchObject({
      nome: '',
      genero: '',
      aparencia: '',
      origem: 'Vale da Cinza',
      companheiro: null,
      classeId: '',
      classePersonalizada: null,
      periciasEscolhidas: [],
    });
    expect(Object.values(vazio.atributos)).toEqual([null, null, null, null, null, null]);
    expect(GENEROS_PERSONAGEM).toEqual([
      { id: 'homem', label: 'Homem' },
      { id: 'mulher', label: 'Mulher' },
      { id: 'nao_informar', label: 'Não informar' },
    ]);
    expect(COMPANHEIRO_TIPOS).toEqual([
      { id: 'pessoa', label: 'Pessoa' },
      { id: 'animal', label: 'Animal' },
    ]);
  });

  it('o atalho Viajante é um Batedor válido com 4 perícias, PV 21 e campos narrativos neutros', () => {
    const rascunho = rascunhoViajante();
    expect(rascunho).toMatchObject({
      genero: 'nao_informar',
      aparencia: '',
      origem: 'Vale da Cinza',
      companheiro: null,
      classePersonalizada: null,
    });
    expect(validarRascunho(rascunho, CLASSES)).toEqual([]);

    const ficha = criarFicha(rascunho, placeholderWorld);
    expect(ficha).toMatchObject({
      nome: 'Viajante',
      genero: 'nao_informar',
      aparencia: '',
      origem: 'Vale da Cinza',
      companheiro: null,
      nivel: 1,
      xp: 0,
      pvAtual: 21,
      pvMaximo: 21,
      defesa: 13,
      iniciativa: 2,
      classe: { id: 'batedor', nome: 'Batedor', personalizada: false },
    });
    expect(ficha.classe.descricao).toMatch(/Lê pegadas/);
    expect(ficha.atributos).toEqual({ for: 10, des: 15, con: 12, int: 13, sab: 14, car: 8 });
    expect(ficha.periciasTreinadas).toEqual(['furtividade', 'investigacao', 'percepcao', 'sobrevivencia']);
    expect(ficha.inventario.map((item) => item.nome)).toEqual([
      'Espada curta',
      'Arco curto',
      'Manto de viagem',
      'Mapa rasgado do porto',
    ]);
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);
  });

  it('valida nome, gênero, origem, classe, distribuição do array e escolha de perícias', () => {
    const rascunho = rascunhoGuerreiro({
      nome: ' ',
      genero: '',
      origem: '',
      atributos: { for: 15, des: 15, con: 13, int: 12, sab: 10, car: null },
      periciasEscolhidas: ['percepcao'],
    });
    const erros = validarRascunho(rascunho, CLASSES);
    expect(erros.map((erro) => erro.campo)).toEqual(
      expect.arrayContaining(['nome', 'genero', 'origem', 'atributos', 'pericias']),
    );

    const semClasse = validarRascunho({ ...rascunhoViajante(), classeId: 'inexistente' }, CLASSES);
    expect(semClasse).toEqual([{ campo: 'classe', mensagem: 'Escolha uma classe para continuar.' }]);
  });

  it('aplica os limites de aparência (250), história (600) e companheiro (nome e descrição 250)', () => {
    expect(LIMITE_APARENCIA).toBe(250);
    expect(LIMITE_HISTORIA).toBe(600);
    expect(LIMITE_DESCRICAO_COMPANHEIRO).toBe(250);

    expect(validarRascunho(rascunhoGuerreiro({ aparencia: 'a'.repeat(250) }), CLASSES)).toEqual([]);
    expect(validarRascunho(rascunhoGuerreiro({ aparencia: 'a'.repeat(251) }), CLASSES)).toEqual([
      { campo: 'aparencia', mensagem: 'A aparência pode ter até 250 caracteres.' },
    ]);
    expect(validarRascunho(rascunhoGuerreiro({ origem: 'a'.repeat(600) }), CLASSES)).toEqual([]);
    expect(validarRascunho(rascunhoGuerreiro({ origem: 'a'.repeat(601) }), CLASSES)).toEqual([
      { campo: 'origem', mensagem: 'Informe uma origem de 2 a 600 caracteres.' },
    ]);

    const companheiroValido = {
      tipo: 'pessoa' as const,
      nome: 'Tia Rosa',
      descricao: 'd'.repeat(250),
    };
    expect(validarRascunho(rascunhoGuerreiro({ companheiro: companheiroValido }), CLASSES)).toEqual([]);
    expect(
      validarRascunho(rascunhoGuerreiro({ companheiro: { ...companheiroValido, nome: ' ' } }), CLASSES),
    ).toEqual([{ campo: 'companheiro', mensagem: 'Informe o nome do companheiro (2 a 40 caracteres).' }]);
    expect(
      validarRascunho(rascunhoGuerreiro({ companheiro: { ...companheiroValido, descricao: 'd'.repeat(251) } }), CLASSES),
    ).toEqual([{ campo: 'companheiro', mensagem: 'A descrição do companheiro pode ter até 250 caracteres.' }]);
  });

  it('leva gênero, aparência, história e companheiro (aparados) para a ficha validada', () => {
    const rascunho = rascunhoGuerreiro({
      nome: '  Bruna  ',
      genero: 'mulher',
      aparencia: '  Olhos cinzentos e casaco de lã gasto.  ',
      origem: '  Uma história longa o bastante para cruzar a porta da taberna.  ',
      companheiro: { tipo: 'animal', nome: '  Corvo  ', descricao: '  Ave de asa marcada que pousa no ombro.  ' },
    });
    expect(validarRascunho(rascunho, CLASSES)).toEqual([]);

    const ficha = criarFicha(rascunho, placeholderWorld);
    expect(ficha).toMatchObject({
      nome: 'Bruna',
      genero: 'mulher',
      aparencia: 'Olhos cinzentos e casaco de lã gasto.',
      origem: 'Uma história longa o bastante para cruzar a porta da taberna.',
      companheiro: {
        tipo: 'animal',
        nome: 'Corvo',
        descricao: 'Ave de asa marcada que pousa no ombro.',
      },
    });
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);
    expect(
      characterSheetSchema.safeParse({ ...ficha, genero: 'outro' }).success,
      'gênero fora do enum',
    ).toBe(false);
    expect(characterSheetSchema.safeParse({ ...ficha, aparencia: 'a'.repeat(251) }).success).toBe(false);
    expect(characterSheetSchema.safeParse({ ...ficha, origem: 'a'.repeat(601) }).success).toBe(false);
    expect(
      characterSheetSchema.safeParse({ ...ficha, companheiro: { ...ficha.companheiro, nome: 'X' } }).success,
    ).toBe(false);
  });

  it('rejeita perícia que não pertence às opções da classe, repetida ou obrigatória', () => {
    const guerreiro = rascunhoGuerreiro({ periciasEscolhidas: ['arcanismo', 'percepcao'] });
    expect(validarRascunho(guerreiro, CLASSES)[0]?.campo).toBe('pericias');

    expect(validarRascunho({ ...guerreiro, periciasEscolhidas: ['percepcao', 'percepcao'] }, CLASSES)[0]?.campo).toBe(
      'pericias',
    );

    expect(
      validarRascunho({ ...guerreiro, periciasEscolhidas: ['atletismo', 'percepcao'] }, CLASSES)[0]?.campo,
    ).toBe('pericias');
  });

  it('aceita as quatro classes com suas perícias obrigatórias e opções válidas', () => {
    const attrs = { for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 };
    for (const classe of CLASSES) {
      const rascunho = rascunhoGuerreiro({
        nome: 'Teste',
        classeId: classe.id,
        atributos: attrs,
        periciasEscolhidas: classe.mecanica.escolhaPericias.opcoes.slice(0, classe.mecanica.escolhaPericias.quantidade),
      });
      expect(validarRascunho(rascunho, CLASSES), classe.id).toEqual([]);
      const ficha = criarFicha(rascunho, placeholderWorld);
      expect(ficha.periciasTreinadas, classe.id).toHaveLength(4);
      expect(ficha.periciasTreinadas).toEqual(
        expect.arrayContaining([...classe.mecanica.periciasObrigatorias, ...rascunho.periciasEscolhidas]),
      );
    }
  });

  it('não constrói ficha com rascunho inválido', () => {
    expect(() => criarFicha({ ...rascunhoViajante(), nome: 'X' }, placeholderWorld)).toThrow(/nome/i);
  });
});

describe('classe personalizada local', () => {
  const textoLadina = 'Uma ladina que vive nas sombras, usa arco e segue rastros';

  it('mapeia o texto por palavras-chave para um dos quatro pacotes draft', () => {
    const casos: Array<[string, string]> = [
      ['Um soldado de espada e escudo que protege a linha com força', 'guerreiro'],
      [textoLadina, 'batedor'],
      ['Um estudioso de magia arcana que lê livros antigos', 'conjurador'],
      ['Uma freira que reza, cura e promete amparo no templo', 'sacerdote'],
      ['Um arqueiro com poderes mágicos', 'batedor'],
      ['Uma pessoa comum de passagem pelo vale', 'guerreiro'],
    ];
    for (const [texto, pacoteId] of casos) {
      const gerada = gerarClassePersonalizada(texto, CLASSES);
      expect(gerada.pacoteId, texto).toBe(pacoteId);
      const pacote = CLASSES.find((classe) => classe.id === pacoteId)!;
      expect(gerada.forte).toBe(pacote.forte);
      expect(gerada.fraco).toBe(pacote.fraco);
      expect(gerada.nome.length, texto).toBeGreaterThanOrEqual(2);
      expect(gerada.nome.length, texto).toBeLessThanOrEqual(40);
      expect(gerada.descricao.length, texto).toBeGreaterThanOrEqual(20);
      expect(gerada.descricao.length, texto).toBeLessThanOrEqual(240);
      expect(gerada.descricao, texto).toContain(texto.slice(0, 24));
    }
  });

  it('gera armas e magias iniciais narrativas coerentes com o pacote, sem repetir na variação', () => {
    expect(LIMITE_ITEM_NARRATIVO_CLASSE).toBe(60);
    expect(MAX_ITENS_NARRATIVOS_CLASSE).toBe(4);

    const batedor = gerarClassePersonalizada(textoLadina, CLASSES);
    expect(batedor.armasIniciais).toEqual(['Arco curto', 'Espada curta']);
    expect(batedor.magiasIniciais).toEqual([]);
    expect(gerarClassePersonalizada(textoLadina, CLASSES, 2).armasIniciais).toEqual(batedor.armasIniciais);
    expect(gerarClassePersonalizada(textoLadina, CLASSES, 2).magiasIniciais).toEqual(batedor.magiasIniciais);

    const conjurador = gerarClassePersonalizada('Um estudioso de magia arcana que lê livros antigos', CLASSES);
    expect(conjurador.armasIniciais).toEqual(['Cajado de cinza', 'Adaga']);
    expect(conjurador.magiasIniciais).toEqual(['Leitura de Cinzas']);

    const guerreiro = gerarClassePersonalizada('Um soldado de espada e escudo', CLASSES);
    expect(guerreiro.armasIniciais).toEqual(['Espada curta']);
    expect(guerreiro.magiasIniciais).toEqual([]);

    for (const classe of CLASSES) {
      const gerada = gerarClassePersonalizada(`Um conceito de ${classe.nome}`, CLASSES);
      expect(gerada.armasIniciais.length, classe.id).toBeGreaterThanOrEqual(1);
      expect(gerada.armasIniciais.length, classe.id).toBeLessThanOrEqual(MAX_ITENS_NARRATIVOS_CLASSE);
      expect(gerada.magiasIniciais.length, classe.id).toBeLessThanOrEqual(MAX_ITENS_NARRATIVOS_CLASSE);
      for (const item of [...gerada.armasIniciais, ...gerada.magiasIniciais]) {
        expect(item.trim().length, `${classe.id}: ${item}`).toBeGreaterThanOrEqual(2);
        expect(item.trim().length, `${classe.id}: ${item}`).toBeLessThanOrEqual(LIMITE_ITEM_NARRATIVO_CLASSE);
      }
    }
  });

  it('é determinística e “Gerar de novo” percorre variações de nome em ciclo', () => {
    const primeira = gerarClassePersonalizada(textoLadina, CLASSES);
    expect(gerarClassePersonalizada(textoLadina, CLASSES)).toEqual(primeira);
    expect(gerarClassePersonalizada(textoLadina, CLASSES, 0)).toEqual(primeira);

    const segunda = gerarClassePersonalizada(textoLadina, CLASSES, 1);
    expect(segunda.nome).not.toBe(primeira.nome);
    expect(segunda.pacoteId).toBe(primeira.pacoteId);
    expect(segunda.descricao).toBe(primeira.descricao);
    expect(gerarClassePersonalizada(textoLadina, CLASSES, 4)).toEqual(primeira);
    expect(gerarClassePersonalizada(textoLadina, CLASSES, -1).nome).toBe(
      gerarClassePersonalizada(textoLadina, CLASSES, 3).nome,
    );
  });

  it('valida o texto livre em 3 a 200 caracteres e recusa texto inválido', () => {
    expect(LIMITE_TEXTO_CLASSE_PERSONALIZADA).toBe(200);
    expect(validarTextoClassePersonalizada('')).toMatch(/3 a 200/);
    expect(validarTextoClassePersonalizada('ab')).toMatch(/3 a 200/);
    expect(validarTextoClassePersonalizada('a'.repeat(201))).toMatch(/3 a 200/);
    expect(validarTextoClassePersonalizada('  Uma vigia do porto  ')).toBeNull();
    expect(() => gerarClassePersonalizada('x'.repeat(201), CLASSES)).toThrow(/3 a 200/);
  });

  it('a ficha guarda o nome personalizado com a mecânica do pacote mapeado', () => {
    const gerada = gerarClassePersonalizada(textoLadina, CLASSES);
    const rascunho: RascunhoPersonagem = { ...rascunhoViajante(), classePersonalizada: gerada };
    expect(validarRascunho(rascunho, CLASSES)).toEqual([]);

    const ficha = criarFicha(rascunho, placeholderWorld);
    expect(ficha.classe).toMatchObject({
      id: 'batedor',
      nome: gerada.nome,
      personalizada: true,
      descricao: gerada.descricao,
      armasIniciais: gerada.armasIniciais,
      magiasIniciais: gerada.magiasIniciais,
    });
    expect(ficha.pvMaximo).toBe(21);
    expect(ficha.defesa).toBe(13);
    expect(ficha.periciasTreinadas).toEqual(['furtividade', 'investigacao', 'percepcao', 'sobrevivencia']);
    expect(ficha.inventario.map((item) => item.nome)).toEqual([
      'Espada curta',
      'Arco curto',
      'Manto de viagem',
      'Mapa rasgado do porto',
    ]);
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);
  });

  it('mantém as armas e magias narrativas como dados da classe, sem alterar inventário nem regras', () => {
    const gerada = gerarClassePersonalizada(textoLadina, CLASSES);
    const personalizada = {
      ...gerada,
      nome: 'Arqueiro Arcano',
      descricao: 'Um arqueiro que canaliza magia pela ponta das flechas.',
      armasIniciais: ['  Arco élfico  ', 'Flechas de prata'],
      magiasIniciais: ['  Flecha de luz  '],
    };
    const rascunho: RascunhoPersonagem = {
      ...rascunhoViajante(),
      classePersonalizada: personalizada,
    };
    expect(validarRascunho(rascunho, CLASSES)).toEqual([]);

    const ficha = criarFicha(rascunho, placeholderWorld);
    expect(ficha.classe.armasIniciais).toEqual(['Arco élfico', 'Flechas de prata']);
    expect(ficha.classe.magiasIniciais).toEqual(['Flecha de luz']);
    expect(ficha.inventario.map((item) => item.nome)).toEqual([
      'Espada curta',
      'Arco curto',
      'Manto de viagem',
      'Mapa rasgado do porto',
    ]);
    expect(ficha.inventario.some((item) => item.nome === 'Arco élfico')).toBe(false);
    expect(ficha.pvMaximo).toBe(21);
    expect(ficha.defesa).toBe(13);
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);

    const semCamposNovos = characterSheetSchema.parse({
      ...ficha,
      classe: {
        id: ficha.classe.id,
        nome: ficha.classe.nome,
        personalizada: true,
        descricao: ficha.classe.descricao,
        atributoChave: ficha.classe.atributoChave,
        pvInicial: ficha.classe.pvInicial,
        pvPorNivel: ficha.classe.pvPorNivel,
        defesaBase: ficha.classe.defesaBase,
      },
    });
    expect(semCamposNovos.classe.armasIniciais).toEqual([]);
    expect(semCamposNovos.classe.magiasIniciais).toEqual([]);
  });

  it('rejeita classe personalizada incoerente com o pacote ou com campos vazios', () => {
    const gerada = gerarClassePersonalizada(textoLadina, CLASSES);
    const incoerente = rascunhoGuerreiro({ classePersonalizada: gerada });
    expect(validarRascunho(incoerente, CLASSES)).toEqual([
      { campo: 'classe', mensagem: 'A classe personalizada não corresponde ao pacote escolhido.' },
    ]);

    const vazia = rascunhoGuerreiro({ classePersonalizada: { ...gerada, pacoteId: 'guerreiro', nome: ' ' } });
    expect(validarRascunho(vazia, CLASSES)[0]?.campo).toBe('classe');

    const pacoteInexistente = rascunhoGuerreiro({
      classePersonalizada: { ...gerada, pacoteId: 'inexistente' },
    });
    expect(validarRascunho(pacoteInexistente, CLASSES)[0]?.campo).toBe('classe');
  });

  it('valida os limites das armas e magias iniciais narrativas', () => {
    const gerada = gerarClassePersonalizada(textoLadina, CLASSES);
    const base = rascunhoGuerreiro({
      classePersonalizada: { ...gerada, pacoteId: 'guerreiro', armasIniciais: [], magiasIniciais: [] },
    });

    expect(validarRascunho(base, CLASSES)).toEqual([
      { campo: 'classe', mensagem: 'Informe de 1 a 4 armas iniciais para a classe personalizada.' },
    ]);

    const armasDemais = rascunhoGuerreiro({
      classePersonalizada: {
        ...gerada,
        pacoteId: 'guerreiro',
        armasIniciais: ['a', 'b', 'c', 'd', 'e'],
        magiasIniciais: [],
      },
    });
    expect(validarRascunho(armasDemais, CLASSES)[0]?.campo).toBe('classe');

    const armaLonga = rascunhoGuerreiro({
      classePersonalizada: {
        ...gerada,
        pacoteId: 'guerreiro',
        armasIniciais: ['x'.repeat(LIMITE_ITEM_NARRATIVO_CLASSE + 1)],
        magiasIniciais: [],
      },
    });
    expect(validarRascunho(armaLonga, CLASSES)[0]?.campo).toBe('classe');

    const magiasDemais = rascunhoGuerreiro({
      classePersonalizada: {
        ...gerada,
        pacoteId: 'guerreiro',
        armasIniciais: ['Espada curta'],
        magiasIniciais: ['a', 'b', 'c', 'd', 'e'],
      },
    });
    expect(validarRascunho(magiasDemais, CLASSES)[0]?.campo).toBe('classe');

    const magiaVazia = rascunhoGuerreiro({
      classePersonalizada: {
        ...gerada,
        pacoteId: 'guerreiro',
        armasIniciais: ['Espada curta'],
        magiasIniciais: [' '],
      },
    });
    expect(validarRascunho(magiaVazia, CLASSES)[0]?.campo).toBe('classe');
  });
});

describe('distribuição automática de atributos', () => {
  it('distribui o array padrão exato com o atributo-chave em 15, de forma determinística', () => {
    const contextos = [
      '',
      'Um estudioso de livros e magia arcana',
      'Uma pessoa forte, ágil, resistente, atenta e persuasiva',
    ];
    for (const classe of CLASSES) {
      for (const contexto of contextos) {
        const atributos = distribuirAtributosAutomaticamente(classe, contexto);
        expect(atributos[classe.mecanica.atributoChave], `${classe.id}: chave`).toBe(15);
        expect(
          Object.values(atributos).sort((a, b) => b - a),
          `${classe.id}: permutação`,
        ).toEqual([...ARRAY_PADRAO_ATRIBUTOS].sort((a, b) => b - a));
        expect(distribuirAtributosAutomaticamente(classe, contexto)).toEqual(atributos);
      }
    }
  });

  it('sem palavras reconhecidas mantém a ordem fixa dos atributos restantes', () => {
    const batedor = CLASSES.find((classe) => classe.id === 'batedor')!;
    const guerreiro = CLASSES.find((classe) => classe.id === 'guerreiro')!;
    expect(distribuirAtributosAutomaticamente(batedor)).toEqual({
      des: 15,
      for: 14,
      con: 13,
      int: 12,
      sab: 10,
      car: 8,
    });
    expect(distribuirAtributosAutomaticamente(guerreiro, '   ')).toEqual({
      for: 15,
      des: 14,
      con: 13,
      int: 12,
      sab: 10,
      car: 8,
    });
  });

  it('usa palavras do contexto narrativo, sem depender de acentos, para favorecer atributos', () => {
    const batedor = CLASSES.find((classe) => classe.id === 'batedor')!;
    const guerreiro = CLASSES.find((classe) => classe.id === 'guerreiro')!;

    const intelectual = distribuirAtributosAutomaticamente(batedor, 'Um estudioso de livros e magia arcana');
    expect(intelectual.int).toBe(14);
    expect(intelectual.for).toBe(13);
    expect(intelectual.car).toBe(8);

    expect(distribuirAtributosAutomaticamente(guerreiro, 'Antigo batedor ágil, rápido e silencioso').des).toBe(14);
    expect(
      distribuirAtributosAutomaticamente(guerreiro, 'Alguém atento que percebe cada detalhe e confia na intuição').sab,
    ).toBe(14);
    expect(
      distribuirAtributosAutomaticamente(guerreiro, 'Uma pessoa persuasiva que conversa e inspira confiança').car,
    ).toBe(14);
    expect(
      distribuirAtributosAutomaticamente(guerreiro, 'Um viajante resistente, vigoroso e incansável').con,
    ).toBe(14);
  });

  it('o resultado passa na validação de criação com as perícias de qualquer classe', () => {
    for (const classe of CLASSES) {
      const pericias = classe.mecanica.escolhaPericias.opcoes.slice(0, classe.mecanica.escolhaPericias.quantidade);
      for (const contexto of ['', 'forte e leal']) {
        const rascunho = rascunhoGuerreiro({
          classeId: classe.id,
          atributos: distribuirAtributosAutomaticamente(classe, contexto),
          periciasEscolhidas: pericias,
        });
        expect(validarRascunho(rascunho, CLASSES), `${classe.id} / ${contexto}`).toEqual([]);
      }
    }
  });
});

describe('permuta manual de atributos no array padrão', () => {
  const base = { for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 };

  it('troca o valor com o vizinho imediatamente acima ou abaixo sem mutar a entrada', () => {
    const copia = { ...base };
    const aumentou = permutarAtributoNoArray(base, 'des', 'aumentar');
    expect(base).toEqual(copia);
    expect(aumentou).toEqual({
      atributos: { for: 14, des: 15, con: 13, int: 12, sab: 10, car: 8 },
      atributoOrigem: 'des',
      atributoDestino: 'for',
      valorOrigemAnterior: 14,
      valorDestinoAnterior: 15,
    });

    const diminuiu = permutarAtributoNoArray(base, 'des', 'diminuir');
    expect(diminuiu).toEqual({
      atributos: { for: 15, des: 13, con: 14, int: 12, sab: 10, car: 8 },
      atributoOrigem: 'des',
      atributoDestino: 'con',
      valorOrigemAnterior: 14,
      valorDestinoAnterior: 13,
    });

    const menor = permutarAtributoNoArray(base, 'car', 'aumentar');
    expect(menor?.atributos).toEqual({ for: 15, des: 14, con: 13, int: 12, sab: 8, car: 10 });
    expect(menor?.atributoDestino).toBe('sab');
  });

  it('não permite passar dos extremos (15 no topo, 8 na base) e ignora atributos fora do array', () => {
    expect(permutarAtributoNoArray(base, 'for', 'aumentar')).toBeNull();
    expect(permutarAtributoNoArray(base, 'car', 'diminuir')).toBeNull();
    expect(
      permutarAtributoNoArray({ ...base, for: null }, 'for', 'diminuir'),
    ).toBeNull();
    expect(
      permutarAtributoNoArray({ ...base, for: 16, des: 15 }, 'for', 'diminuir'),
    ).toBeNull();
    expect(
      permutarAtributoNoArray({ for: 15, des: null, con: null, int: null, sab: null, car: null }, 'for', 'diminuir'),
    ).toBeNull();
  });

  it('aplicar a direção oposta restaura exatamente a distribuição original', () => {
    const desceu = permutarAtributoNoArray(base, 'for', 'diminuir');
    expect(desceu?.atributos).toEqual({ for: 14, des: 15, con: 13, int: 12, sab: 10, car: 8 });
    const voltou = permutarAtributoNoArray(desceu!.atributos, 'for', 'aumentar');
    expect(voltou?.atributos).toEqual(base);
  });
});

describe('CharacterSheet e estado inicial', () => {
  it('o schema rejeita atributos fora da faixa, perícia duplicada e PV acima do máximo', () => {
    const valida = criarFicha(rascunhoViajante(), placeholderWorld);
    expect(characterSheetSchema.safeParse({ ...valida, atributos: { ...valida.atributos, for: 0 } }).success).toBe(
      false,
    );
    expect(
      characterSheetSchema.safeParse({
        ...valida,
        periciasTreinadas: ['percepcao', 'percepcao', 'furtividade', 'investigacao'],
      }).success,
    ).toBe(false);
    expect(characterSheetSchema.safeParse({ ...valida, pvAtual: 22 }).success).toBe(false);
    expect(characterSheetSchema.safeParse({ ...valida, periciasTreinadas: ['percepcao'] }).success).toBe(false);
  });

  it('cria estado de campanha com personagem, missão inicial e relações determinísticas', () => {
    const ficha = criarFicha(rascunhoViajante(), placeholderWorld);
    const estado = criarEstadoInicial(ficha, placeholderWorld, placeholderAdventure);

    expect(estado.localAtualId).toBe('taberna-corvo-torto');
    expect(estado.personagem).toEqual(ficha);
    expect(estado.missoes).toEqual([
      { id: 'o-dizimo-de-cinza', estagioAtualId: 'prologo', concluida: false },
    ]);
    expect(estado.relacoes).toEqual({
      'odila-varga': { disposicao: 'desconhecido', nota: 'Ainda não há memória deste encontro.' },
      'breno-cao-magro': { disposicao: 'desconhecido', nota: 'Ainda não há memória deste encontro.' },
    });

    const resumo = criarRulesetD20Medio().resumirParaIA(estado);
    expect(resumo).toContain('Viajante — Batedor nível 1');
    expect(resumo).toContain('PV 21/21');
    expect(resumo).toContain('Missões ativas: o-dizimo-de-cinza (estágio prologo)');
  });
});
