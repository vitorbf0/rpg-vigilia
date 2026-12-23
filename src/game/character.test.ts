import { describe, expect, it } from 'vitest';
import { placeholderAdventure, placeholderWorld } from '../content/placeholderWorld';
import { criarEstadoInicial } from './campaign';
import {
  ARRAY_PADRAO_ATRIBUTOS,
  characterSheetSchema,
  criarFicha,
  rascunhoViajante,
  rascunhoVazio,
  validarRascunho,
  type RascunhoPersonagem,
} from './character';
import { criarRulesetD20Medio } from './rules';

describe('criação de personagem — validação', () => {
  it('expõe o array padrão e um rascunho vazio com origem padrão', () => {
    expect(ARRAY_PADRAO_ATRIBUTOS).toEqual([15, 14, 13, 12, 10, 8]);
    const vazio = rascunhoVazio();
    expect(vazio).toMatchObject({
      nome: '',
      origem: 'Vale da Cinza',
      classeId: '',
      periciasEscolhidas: [],
    });
    expect(Object.values(vazio.atributos)).toEqual([null, null, null, null, null, null]);
  });

  it('o atalho Viajante é um Batedor válido com 4 perícias e PV 21', () => {
    const rascunho = rascunhoViajante();
    expect(validarRascunho(rascunho, placeholderWorld.classesBase)).toEqual([]);

    const ficha = criarFicha(rascunho, placeholderWorld);
    expect(ficha).toMatchObject({
      nome: 'Viajante',
      origem: 'Vale da Cinza',
      nivel: 1,
      xp: 0,
      pvAtual: 21,
      pvMaximo: 21,
      defesa: 13,
      iniciativa: 2,
      classe: { id: 'batedor', nome: 'Batedor' },
    });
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

  it('valida nome, origem, classe, distribuição do array e escolha de perícias', () => {
    const rascunho: RascunhoPersonagem = {
      nome: ' ',
      origem: '',
      classeId: 'guerreiro',
      atributos: { for: 15, des: 15, con: 13, int: 12, sab: 10, car: null },
      periciasEscolhidas: ['percepcao'],
    };
    const erros = validarRascunho(rascunho, placeholderWorld.classesBase);
    expect(erros.map((erro) => erro.campo)).toEqual(expect.arrayContaining(['nome', 'origem', 'atributos', 'pericias']));

    const semClasse = validarRascunho({ ...rascunhoViajante(), classeId: 'inexistente' }, placeholderWorld.classesBase);
    expect(semClasse).toEqual([{ campo: 'classe', mensagem: 'Escolha uma classe para continuar.' }]);
  });

  it('rejeita perícia que não pertence às opções da classe, repetida ou obrigatória', () => {
    const guerreiro: RascunhoPersonagem = {
      nome: 'Bruna',
      origem: 'Vale da Cinza',
      classeId: 'guerreiro',
      atributos: { for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 },
      periciasEscolhidas: ['arcanismo', 'percepcao'],
    };
    expect(validarRascunho(guerreiro, placeholderWorld.classesBase)[0]?.campo).toBe('pericias');

    expect(
      validarRascunho({ ...guerreiro, periciasEscolhidas: ['percepcao', 'percepcao'] }, placeholderWorld.classesBase)[0]
        ?.campo,
    ).toBe('pericias');

    expect(
      validarRascunho({ ...guerreiro, periciasEscolhidas: ['atletismo', 'percepcao'] }, placeholderWorld.classesBase)[0]
        ?.campo,
    ).toBe('pericias');
  });

  it('aceita as quatro classes com suas perícias obrigatórias e opções válidas', () => {
    const attrs = { for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 };
    for (const classe of placeholderWorld.classesBase) {
      const rascunho: RascunhoPersonagem = {
        nome: 'Teste',
        origem: 'Vale da Cinza',
        classeId: classe.id,
        atributos: attrs,
        periciasEscolhidas: classe.mecanica.escolhaPericias.opcoes.slice(0, classe.mecanica.escolhaPericias.quantidade),
      };
      expect(validarRascunho(rascunho, placeholderWorld.classesBase), classe.id).toEqual([]);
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
