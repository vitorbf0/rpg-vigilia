import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../character';
import { fichaViajantePlaceholder } from '../__fixtures__/characterFixture';
import type { CampaignState } from '../schema';
import { criarRulesetD20Medio, type CheckRequest, type EfeitoMecanico } from './d20Medio';
import type { Rng } from './types';

function fixedRng(...values: number[]): Rng & { calls: number[] } {
  const queue = [...values];
  const calls: number[] = [];
  return {
    calls,
    roll(sides: number): number {
      calls.push(sides);
      const next = queue.shift();
      if (next === undefined) {
        throw new Error('Sequência de RNG esgotada no teste.');
      }
      return next;
    },
  };
}

const FICHA: CharacterSheet = fichaViajantePlaceholder;

describe('Ruleset d20-medio v0.1.0 — derivar', () => {
  it('expõe identidade, catálogo e versão', () => {
    const ruleset = criarRulesetD20Medio();
    expect(ruleset.id).toBe('d20-medio');
    expect(ruleset.versao).toBe('0.1.0');
    expect(ruleset.atributos).toHaveLength(6);
    expect(ruleset.pericias).toHaveLength(10);
  });

  it('deriva PV, Defesa, Iniciativa e bônus das perícias', () => {
    const ruleset = criarRulesetD20Medio();
    const derived = ruleset.derivar(FICHA);

    // Viajante Batedor: PV 20 + mod(CON 12 = +1) = 21; Defesa 11 + mod(DES 15 = +2) = 13.
    expect(derived.pvMaximo).toBe(21);
    expect(derived.defesa).toBe(13);
    expect(derived.iniciativa).toBe(2);
    expect(derived.proficiencia).toBe(2);
    expect(derived.modificadores).toMatchObject({ for: 0, des: 2, con: 1, int: 1, sab: 2, car: -1 });
    expect(derived.bonusPericias).toEqual({
      atletismo: 0,
      acrobacia: 2,
      furtividade: 4,
      investigacao: 3,
      percepcao: 4,
      persuasao: -1,
      intimidacao: -1,
      enganacao: -1,
      sobrevivencia: 4,
      arcanismo: 1,
    });
  });

  it('usa a tabela de proficiência por nível e soma PV por nível', () => {
    const ruleset = criarRulesetD20Medio();
    const nivel5: CharacterSheet = {
      ...FICHA,
      nivel: 5,
      atributos: { ...FICHA.atributos, con: 8 },
    };
    const derived = ruleset.derivar(nivel5);

    // PV 20 + mod(CON 8 = -1) + 4 níveis × 5 = 39; proficiência nível 5 = +3.
    expect(derived.pvMaximo).toBe(39);
    expect(derived.proficiencia).toBe(3);
    expect(derived.bonusPericias.percepcao).toBe(5);
    expect(derived.bonusPericias.atletismo).toBe(0);
  });
});

describe('Ruleset d20-medio v0.1.0 — resolverTeste', () => {
  const pedido: CheckRequest = { pericia: 'percepcao', dificuldade: 'media' };

  it('rola 1d20, soma modificador + proficiência e compara com a CD', () => {
    const rng = fixedRng(10);
    const ruleset = criarRulesetD20Medio(rng);
    const result = ruleset.resolverTeste(pedido, FICHA);

    expect(rng.calls).toEqual([20]);
    expect(result).toMatchObject({
      pericia: 'percepcao',
      periciaLabel: 'Percepção',
      atributo: 'sab',
      dificuldade: 'media',
      cd: 13,
      dados: [10],
      dado: 10,
      modificador: 2,
      proficiencia: 2,
      bonus: 4,
      total: 14,
      modo: 'normal',
      sucesso: true,
      critico: null,
    });
  });

  it('soma apenas o modificador quando a perícia não é treinada', () => {
    const rng = fixedRng(10);
    const ruleset = criarRulesetD20Medio(rng);
    const result = ruleset.resolverTeste({ pericia: 'atletismo', dificuldade: 'media' }, FICHA);

    expect(result).toMatchObject({ modificador: 0, proficiencia: 0, bonus: 0, total: 10, sucesso: false });
  });

  it('vantagem rola 2d20 e usa o maior; desvantagem usa o menor', () => {
    const rngAdv = fixedRng(4, 17);
    const rulesetAdv = criarRulesetD20Medio(rngAdv);
    const adv = rulesetAdv.resolverTeste(pedido, FICHA, { vantagens: 1 });

    expect(rngAdv.calls).toEqual([20, 20]);
    expect(adv.dados).toEqual([4, 17]);
    expect(adv.dado).toBe(17);
    expect(adv.modo).toBe('vantagem');
    expect(adv.total).toBe(21);
    expect(adv.sucesso).toBe(true);

    const rngDis = fixedRng(18, 3);
    const rulesetDis = criarRulesetD20Medio(rngDis);
    const dis = rulesetDis.resolverTeste(pedido, FICHA, { desvantagens: 2 });

    expect(dis.dados).toEqual([18, 3]);
    expect(dis.dado).toBe(3);
    expect(dis.modo).toBe('desvantagem');
    expect(dis.total).toBe(7);
    expect(dis.sucesso).toBe(false);
  });

  it('fontes de vantagem e desvantagem se cancelam e não empilham', () => {
    const normal = criarRulesetD20Medio(fixedRng(11)).resolverTeste(pedido, FICHA, {
      vantagens: 2,
      desvantagens: 2,
    });
    expect(normal.modo).toBe('normal');
    expect(normal.dados).toEqual([11]);

    const aindaVantagem = criarRulesetD20Medio(fixedRng(2, 19)).resolverTeste(pedido, FICHA, {
      vantagens: 3,
      desvantagens: 1,
    });
    expect(aindaVantagem.modo).toBe('vantagem');
    expect(aindaVantagem.dados).toEqual([2, 19]);
    expect(aindaVantagem.dado).toBe(19);

    const aindaDesvantagem = criarRulesetD20Medio(fixedRng(19, 2)).resolverTeste(pedido, FICHA, {
      vantagens: 1,
      desvantagens: 3,
    });
    expect(aindaDesvantagem.modo).toBe('desvantagem');
    expect(aindaDesvantagem.dados).toEqual([19, 2]);
    expect(aindaDesvantagem.dado).toBe(2);
  });

  it('20 natural é sucesso automático e crítico, mesmo abaixo da CD', () => {
    const ruleset = criarRulesetD20Medio(fixedRng(20));
    const result = ruleset.resolverTeste({ pericia: 'persuasao', dificuldade: 'muito_dificil' }, FICHA);

    // Persuasão não treinada: +(-1); 20 − 1 = 19. O crítico garante o sucesso.
    expect(result.total).toBe(19);
    expect(result.sucesso).toBe(true);
    expect(result.critico).toBe('sucesso');

    const ruleset2 = criarRulesetD20Medio(fixedRng(20));
    const result2 = ruleset2.resolverTeste({ pericia: 'atletismo', dificuldade: 'muito_dificil' }, FICHA);
    expect(result2.total).toBe(20);
    expect(result2.sucesso).toBe(true);
  });

  it('20 natural vence até CD alta com bônus negativo extremo', () => {
    const fraco: CharacterSheet = { ...FICHA, atributos: { ...FICHA.atributos, car: 1 } };
    const result = criarRulesetD20Medio(fixedRng(20)).resolverTeste(
      { pericia: 'persuasao', dificuldade: 'muito_dificil' },
      fraco,
    );
    expect(result.total).toBe(15);
    expect(result.cd).toBe(19);
    expect(result.sucesso).toBe(true);
    expect(result.critico).toBe('sucesso');
  });

  it('1 natural é falha automática e crítico, mesmo acima da CD', () => {
    const forte: CharacterSheet = { ...FICHA, atributos: { ...FICHA.atributos, sab: 30 } };
    const result = criarRulesetD20Medio(fixedRng(1)).resolverTeste(
      { pericia: 'percepcao', dificuldade: 'facil' },
      forte,
    );
    expect(result.total).toBe(13);
    expect(result.cd).toBe(10);
    expect(result.sucesso).toBe(false);
    expect(result.critico).toBe('falha');
  });

  it('com vantagem, o crítico depende do dado escolhido', () => {
    const comVinte = criarRulesetD20Medio(fixedRng(20, 4)).resolverTeste(pedido, FICHA, { vantagens: 1 });
    expect(comVinte.dado).toBe(20);
    expect(comVinte.critico).toBe('sucesso');

    const comUm = criarRulesetD20Medio(fixedRng(1, 18)).resolverTeste(pedido, FICHA, { desvantagens: 1 });
    expect(comUm.dado).toBe(1);
    expect(comUm.critico).toBe('falha');
    expect(comUm.sucesso).toBe(false);
  });

  it('rejeita perícia desconhecida em tempo de execução', () => {
    const ruleset = criarRulesetD20Medio(fixedRng(10));
    expect(() =>
      ruleset.resolverTeste({ pericia: 'inexistente', dificuldade: 'media' } as unknown as CheckRequest, FICHA),
    ).toThrow(/Perícia desconhecida/);
  });

  it('prepara o teste sem consumir RNG e com os mesmos campos que o resultado', () => {
    const rng = fixedRng();
    const ruleset = criarRulesetD20Medio(rng);
    const preparo = ruleset.prepararTeste(pedido, FICHA);

    expect(rng.calls).toEqual([]);
    expect(preparo).toEqual({
      pericia: 'percepcao',
      periciaLabel: 'Percepção',
      atributo: 'sab',
      dificuldade: 'media',
      cd: 13,
      modificador: 2,
      proficiencia: 2,
      bonus: 4,
      modo: 'normal',
    });

    const resultado = criarRulesetD20Medio(fixedRng(10)).resolverTeste(pedido, FICHA);
    expect(resultado).toMatchObject(preparo);
  });

  it('prepara perícia não treinada e modos de vantagem/desvantagem sem rolar', () => {
    const rng = fixedRng();
    const ruleset = criarRulesetD20Medio(rng);

    const semTreino = ruleset.prepararTeste({ pericia: 'atletismo', dificuldade: 'dificil' }, FICHA);
    expect(semTreino).toMatchObject({
      periciaLabel: 'Atletismo',
      dificuldade: 'dificil',
      cd: 16,
      modificador: 0,
      proficiencia: 0,
      bonus: 0,
      modo: 'normal',
    });

    expect(ruleset.prepararTeste(pedido, FICHA, { vantagens: 2, desvantagens: 1 }).modo).toBe('vantagem');
    expect(ruleset.prepararTeste(pedido, FICHA, { vantagens: 1, desvantagens: 3 }).modo).toBe('desvantagem');
    expect(ruleset.prepararTeste(pedido, FICHA, { vantagens: 2, desvantagens: 2 }).modo).toBe('normal');
    expect(rng.calls).toEqual([]);
  });

  it('usa apenas o RNG injetado; nenhum arquivo de regra chama Math.random', () => {
    const rulesDir = new URL('./', import.meta.url);
    for (const file of ['catalog.ts', 'rng.ts', 'd20Medio.ts', 'types.ts']) {
      const source = readFileSync(new URL(file, rulesDir), 'utf8');
      expect(source, file).not.toContain('Math.random');
    }
  });
});

describe('Ruleset d20-medio v0.1.0 — aplicarEfeitos e resumirParaIA', () => {
  const base = (): CampaignState => ({
    localAtualId: 'taberna-corvo-torto',
    flags: {},
    personagem: { ...FICHA, condicoes: [], inventario: FICHA.inventario.map((item) => ({ ...item })) },
    missoes: [{ id: 'o-dizimo-de-cinza', estagioAtualId: 'prologo', concluida: false }],
    relacoes: { 'odila-varga': { disposicao: 'desconhecido', nota: 'Ainda não há memória.' } },
  });

  it('aplica PV com limite entre 0 e o máximo, condições, flags e itens sem mutar a entrada', () => {
    const ruleset = criarRulesetD20Medio();
    const estado = base();
    const efeitos: EfeitoMecanico[] = [
      { tipo: 'pv', delta: -50 },
      { tipo: 'condicao', id: 'ferido', adicionar: true },
      { tipo: 'flag', chave: 'flag:ouviu-fofoca-do-porto', valor: true },
      { tipo: 'item', itemId: 'moeda-de-prata-fria', nome: 'Moeda de prata fria', delta: 1 },
    ];
    const next = ruleset.aplicarEfeitos(estado, efeitos);

    expect(next.personagem?.pvAtual).toBe(0);
    expect(next.personagem?.condicoes).toEqual(['ferido']);
    expect(next.flags['flag:ouviu-fofoca-do-porto']).toBe(true);
    expect(next.personagem?.inventario.some((item) => item.nome === 'Moeda de prata fria')).toBe(true);
    expect(estado.personagem?.pvAtual).toBe(21);
    expect(estado.flags).toEqual({});

    const healed = ruleset.aplicarEfeitos(next, [
      { tipo: 'pv', delta: 99 },
      { tipo: 'condicao', id: 'ferido', adicionar: false },
    ]);
    expect(healed.personagem?.pvAtual).toBe(21);
    expect(healed.personagem?.condicoes).toEqual([]);
  });

  it('gera resumo mecânico determinístico, curto e em pt-BR', () => {
    const ruleset = criarRulesetD20Medio();
    const estado = base();
    if (!estado.personagem) {
      throw new Error('Fixture sem personagem.');
    }
    estado.personagem.pvAtual = 17;
    estado.personagem.condicoes = ['ferido'];
    estado.relacoes['breno-cao-magro'] = { disposicao: 'desconfiado', nota: 'Mede cada palavra.' };

    const resumo = ruleset.resumirParaIA(estado);

    expect(resumo).toBe(ruleset.resumirParaIA(estado));
    expect(resumo).toContain('Personagem: Viajante — Batedor nível 1');
    expect(resumo).toContain('PV 17/21');
    expect(resumo).toContain('Defesa 13');
    expect(resumo).toContain('Iniciativa +2');
    expect(resumo).toContain('Condições: ferido');
    expect(resumo).toContain('Inventário: Espada curta, Arco curto, Manto de viagem, Mapa rasgado do porto');
    expect(resumo).toContain('Local atual: taberna-corvo-torto');
    expect(resumo).toContain('Missões ativas: o-dizimo-de-cinza (estágio prologo)');
    expect(resumo).toContain('breno-cao-magro=desconfiado');
    expect(resumo).toContain('odila-varga=desconhecido');
    expect(resumo.split('\n').length).toBeLessThanOrEqual(10);
    expect(resumo).not.toContain('Aparência:');
    expect(resumo).not.toContain('História:');
    expect(resumo).not.toContain('Companheiro:');
  });

  it('inclui aparência, companheiro e classe personalizada com cortes determinísticos', () => {
    const ruleset = criarRulesetD20Medio();
    const estado = base();
    if (!estado.personagem) {
      throw new Error('Fixture sem personagem.');
    }
    estado.personagem = {
      ...estado.personagem,
      nome: 'Bruna',
      aparencia: `${'a'.repeat(170)}\nsegunda linha`,
      origem: `${'A'.repeat(100)} ${'B'.repeat(200)}`,
      companheiro: { tipo: 'animal', nome: 'Corvo', descricao: 'd'.repeat(200) },
      classe: {
        ...estado.personagem.classe,
        nome: 'Sombra do Cais',
        personalizada: true,
        descricao: 'Uma leitura do jogador.',
        armasIniciais: ['Arco élfico', 'Flechas de prata'],
        magiasIniciais: ['Flecha de luz'],
      },
    };

    const resumo = ruleset.resumirParaIA(estado);
    const linhas = resumo.split('\n');

    expect(resumo).toBe(ruleset.resumirParaIA(estado));
    expect(linhas[0]).toBe(
      `Personagem: Bruna — Sombra do Cais (classe personalizada) nível 1 (${'A'.repeat(79)}…); PV 21/21; Defesa 13; Iniciativa +2.`,
    );
    expect(linhas[1]).toBe(`Aparência: ${'a'.repeat(159)}…`);
    expect(linhas[2]).toBe(`História: ${'A'.repeat(100)} ${'B'.repeat(138)}…`);
    expect(linhas[3]).toBe(`Companheiro: Animal Corvo — ${'d'.repeat(159)}…`);
    expect(linhas[4]).toBe(
      'Classe personalizada: Uma leitura do jogador. Armas iniciais: Arco élfico, Flechas de prata; Magias iniciais: Flecha de luz.',
    );
    expect(linhas.length).toBeLessThanOrEqual(12);
    expect(resumo).not.toContain('segunda linha');
  });

  it('omite a linha de classe personalizada para classes padrão e corta os detalhes longos', () => {
    const ruleset = criarRulesetD20Medio();
    const padrao = ruleset.resumirParaIA(base());
    expect(padrao).not.toContain('Classe personalizada:');

    const estado = base();
    if (!estado.personagem) {
      throw new Error('Fixture sem personagem.');
    }
    estado.personagem = {
      ...estado.personagem,
      classe: {
        ...estado.personagem.classe,
        nome: 'Classe Longa',
        personalizada: true,
        descricao: `Descrição ${'x'.repeat(300)}`,
        armasIniciais: ['Arma longa'],
        magiasIniciais: ['Magia longa'],
      },
    };
    const resumo = ruleset.resumirParaIA(estado);
    const linha = resumo.split('\n').find((item) => item.startsWith('Classe personalizada:'));
    expect(linha).toBeDefined();
    expect(linha!.length).toBeLessThanOrEqual('Classe personalizada: '.length + 160);
    expect(linha!.endsWith('…')).toBe(true);
    expect(resumo.split('\n').length).toBeLessThanOrEqual(12);
  });

  it('inclui aparência e companheiro curtos e só abre linha de história quando o cabeçalho corta', () => {
    const ruleset = criarRulesetD20Medio();
    const estado = base();
    if (!estado.personagem) {
      throw new Error('Fixture sem personagem.');
    }
    estado.personagem = {
      ...estado.personagem,
      aparencia: 'Cabelo curto',
      companheiro: { tipo: 'pessoa', nome: 'Tia Rosa', descricao: 'Cuida das ervas' },
    };

    const linhas = ruleset.resumirParaIA(estado).split('\n');
    expect(linhas[0]).toContain('Personagem: Viajante — Batedor nível 1 (Vale da Cinza);');
    expect(linhas[1]).toBe('Aparência: Cabelo curto.');
    expect(linhas[2]).toBe('Companheiro: Pessoa Tia Rosa — Cuida das ervas.');
    expect(linhas.join('\n')).not.toContain('História:');

    estado.personagem = {
      ...estado.personagem,
      companheiro: { tipo: 'pessoa', nome: 'Tia Rosa', descricao: '' },
      aparencia: '',
    };
    expect(ruleset.resumirParaIA(estado)).toContain('Companheiro: Pessoa Tia Rosa.');
  });

  it('resume estado sem personagem sem quebrar', () => {
    const ruleset = criarRulesetD20Medio();
    const resumo = ruleset.resumirParaIA({
      localAtualId: null,
      flags: {},
      personagem: null,
      missoes: [],
      relacoes: {},
    });
    expect(resumo).toContain('Personagem: nenhum');
    expect(resumo).toContain('Condições: nenhuma');
    expect(resumo).toContain('Missões ativas: nenhuma');
  });
});
