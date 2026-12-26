import { calcularDefesa, calcularPvMaximo, type CharacterSheet } from '../character';
import type { CampaignState } from '../schema';
import {
  ATRIBUTOS,
  DIFICULDADES,
  PERICIAS,
  atributoDef,
  cdParaDificuldade,
  dificuldadeDef,
  formatarModificador,
  modificadorAtributo,
  periciaDef,
  proficienciaParaNivel,
} from './catalog';
import { cryptoRng } from './rng';
import type {
  AttributeDef,
  AttributeId,
  CheckMode,
  CheckOptions,
  CheckPreparation,
  CheckRequest,
  CheckResult,
  DerivedStats,
  DifficultyDef,
  EfeitoMecanico,
  Rng,
  SkillDef,
  SkillId,
} from './types';

export type { CheckOptions, CheckPreparation, CheckRequest, CheckResult, EfeitoMecanico } from './types';

export const D20_MEDIO_ID = 'd20-medio' as const;
export const D20_MEDIO_VERSAO = '0.1.0';

export interface Ruleset {
  readonly id: typeof D20_MEDIO_ID;
  readonly versao: string;
  readonly atributos: readonly AttributeDef[];
  readonly pericias: readonly SkillDef[];
  readonly dificuldades: readonly DifficultyDef[];
  derivar(ficha: CharacterSheet): DerivedStats;
  /** Deriva CD, bônus e modo sem rolar nem consumir RNG. */
  prepararTeste(pedido: CheckRequest, ficha: CharacterSheet, opcoes?: CheckOptions): CheckPreparation;
  resolverTeste(pedido: CheckRequest, ficha: CharacterSheet, opcoes?: CheckOptions): CheckResult;
  aplicarEfeitos(estado: CampaignState, efeitos: readonly EfeitoMecanico[]): CampaignState;
  resumirParaIA(estado: CampaignState): string;
}

function fontesValidas(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.trunc(value));
}

function rolarD20(rng: Rng): number {
  const value = rng.roll(20);
  if (!Number.isInteger(value) || value < 1 || value > 20) {
    throw new Error(`O RNG retornou um valor inválido para d20: ${String(value)}.`);
  }
  return value;
}

function modoDoTeste(opcoes: CheckOptions): CheckMode {
  // Fontes se cancelam 1 a 1 e nunca empilham: o resultado é no máximo 2d20.
  const vantagens = fontesValidas(opcoes.vantagens);
  const desvantagens = fontesValidas(opcoes.desvantagens);
  if (vantagens > desvantagens) {
    return 'vantagem';
  }
  if (desvantagens > vantagens) {
    return 'desvantagem';
  }
  return 'normal';
}

function prepararTeste(
  pedido: CheckRequest,
  ficha: CharacterSheet,
  opcoes: CheckOptions = {},
): CheckPreparation {
  const pericia = periciaDef(pedido.pericia);
  const atributo = atributoDef(pericia.attribute);
  const dificuldade = dificuldadeDef(pedido.dificuldade);
  const derived = derivar(ficha);
  const modificador = derived.modificadores[atributo.id];
  const proficiencia = ficha.periciasTreinadas.includes(pericia.id) ? derived.proficiencia : 0;

  return {
    pericia: pericia.id,
    periciaLabel: pericia.label,
    atributo: pericia.attribute,
    dificuldade: dificuldade.id,
    cd: cdParaDificuldade(dificuldade.id),
    modificador,
    proficiencia,
    bonus: modificador + proficiencia,
    modo: modoDoTeste(opcoes),
  };
}

function derivar(ficha: CharacterSheet): DerivedStats {
  const proficiencia = proficienciaParaNivel(ficha.nivel);
  const modificadores = Object.fromEntries(
    ATRIBUTOS.map((atributo) => [atributo.id, modificadorAtributo(ficha.atributos[atributo.id])]),
  ) as Record<AttributeId, number>;

  const treinadas = new Set(ficha.periciasTreinadas);
  const bonusPericias = Object.fromEntries(
    PERICIAS.map((pericia) => [
      pericia.id,
      modificadores[pericia.attribute] + (treinadas.has(pericia.id) ? proficiencia : 0),
    ]),
  ) as Record<SkillId, number>;

  const pvMaximo = calcularPvMaximo(ficha.classe, ficha.nivel, modificadores.con);
  const defesa = calcularDefesa(ficha.classe, modificadores.des);
  const iniciativa = modificadores.des;

  return { pvMaximo, defesa, iniciativa, proficiencia, modificadores, bonusPericias };
}

function clonarEstado(estado: CampaignState): CampaignState {
  return {
    ...estado,
    flags: { ...estado.flags },
    personagem: estado.personagem
      ? {
          ...estado.personagem,
          condicoes: [...estado.personagem.condicoes],
          inventario: estado.personagem.inventario.map((item) => ({ ...item })),
        }
      : null,
    missoes: estado.missoes.map((missao) => ({ ...missao })),
    relacoes: Object.fromEntries(
      Object.entries(estado.relacoes).map(([id, relacao]) => [id, { ...relacao }]),
    ),
  };
}

function aplicarEfeitos(estado: CampaignState, efeitos: readonly EfeitoMecanico[]): CampaignState {
  let next = clonarEstado(estado);

  for (const efeito of efeitos) {
    switch (efeito.tipo) {
      case 'pv': {
        if (!next.personagem) {
          break;
        }
        const maximo = derivar(next.personagem).pvMaximo;
        const atual = next.personagem.pvAtual + Math.trunc(efeito.delta);
        next = {
          ...next,
          personagem: {
            ...next.personagem,
            pvAtual: Math.min(maximo, Math.max(0, atual)),
          },
        };
        break;
      }
      case 'condicao': {
        if (!next.personagem) {
          break;
        }
        const id = efeito.id.trim();
        if (!id) {
          break;
        }
        const possui = next.personagem.condicoes.includes(id);
        const condicoes = efeito.adicionar
          ? possui
            ? next.personagem.condicoes
            : [...next.personagem.condicoes, id]
          : next.personagem.condicoes.filter((condicao) => condicao !== id);
        next = { ...next, personagem: { ...next.personagem, condicoes } };
        break;
      }
      case 'flag': {
        next = { ...next, flags: { ...next.flags, [efeito.chave]: efeito.valor } };
        break;
      }
      case 'item': {
        if (!next.personagem) {
          break;
        }
        const delta = Math.trunc(efeito.delta);
        const existente = next.personagem.inventario.find(
          (item) => (efeito.itemId ? item.id === efeito.itemId : item.nome === efeito.nome),
        );
        if (existente) {
          const quantidade = existente.quantidade + delta;
          const inventario = next.personagem.inventario
            .map((item) =>
              item === existente
                ? {
                    ...item,
                    quantidade,
                    equipado: efeito.equipado ?? item.equipado,
                  }
                : item,
            )
            .filter((item) => item.quantidade > 0);
          next = { ...next, personagem: { ...next.personagem, inventario } };
        } else if (delta > 0) {
          const novo = {
            ...(efeito.itemId ? { id: efeito.itemId } : {}),
            nome: efeito.nome,
            quantidade: delta,
            equipado: efeito.equipado ?? false,
          };
          next = {
            ...next,
            personagem: { ...next.personagem, inventario: [...next.personagem.inventario, novo] },
          };
        }
        break;
      }
      default: {
        const _exhaustive: never = efeito;
        throw new Error(`Efeito mecânico desconhecido: ${String(_exhaustive)}`);
      }
    }
  }

  return next;
}

const LIMITE_ORIGEM_CABECALHO = 80;
const LIMITE_HISTORIA_RESUMO = 240;
const LIMITE_APARENCIA_RESUMO = 160;
const LIMITE_COMPANHEIRO_RESUMO = 160;
const LIMITE_CLASSE_PERSONALIZADA_RESUMO = 160;

function normalizarTextoResumo(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function cortarTextoResumo(texto: string, limite: number): string {
  const limpo = normalizarTextoResumo(texto);
  if (limpo.length <= limite) {
    return limpo;
  }
  return `${limpo.slice(0, Math.max(1, limite - 1)).trimEnd()}…`;
}

function encerrarResumo(texto: string): string {
  return /[.!?…]$/.test(texto) ? texto : `${texto}.`;
}

function resumirParaIA(estado: CampaignState): string {
  const linhas: string[] = [];

  if (estado.personagem) {
    const ficha = estado.personagem;
    const derived = derivar(ficha);
    const origem = normalizarTextoResumo(ficha.origem);
    const origemCabecalho = cortarTextoResumo(origem, LIMITE_ORIGEM_CABECALHO);
    const classeRotulo = `${ficha.classe.nome}${ficha.classe.personalizada ? ' (classe personalizada)' : ''}`;
    linhas.push(
      `Personagem: ${ficha.nome} — ${classeRotulo} nível ${ficha.nivel} (${origemCabecalho}); PV ${ficha.pvAtual}/${derived.pvMaximo}; Defesa ${derived.defesa}; Iniciativa ${formatarModificador(derived.iniciativa)}.`,
    );
    const aparencia = normalizarTextoResumo(ficha.aparencia);
    if (aparencia.length > 0) {
      linhas.push(
        `Aparência: ${encerrarResumo(cortarTextoResumo(aparencia, LIMITE_APARENCIA_RESUMO))}`,
      );
    }
    if (origem.length > LIMITE_ORIGEM_CABECALHO) {
      linhas.push(
        `História: ${encerrarResumo(cortarTextoResumo(origem, LIMITE_HISTORIA_RESUMO))}`,
      );
    }
    if (ficha.companheiro) {
      const tipo = ficha.companheiro.tipo === 'pessoa' ? 'Pessoa' : 'Animal';
      const nome = normalizarTextoResumo(ficha.companheiro.nome);
      const descricao = normalizarTextoResumo(ficha.companheiro.descricao);
      const detalhe =
        descricao.length > 0 ? ` — ${cortarTextoResumo(descricao, LIMITE_COMPANHEIRO_RESUMO)}` : '';
      linhas.push(`Companheiro: ${encerrarResumo(`${tipo} ${nome}${detalhe}`)}`);
    }
    if (ficha.classe.personalizada) {
      const partesClasse: string[] = [];
      const descricaoClasse = normalizarTextoResumo(ficha.classe.descricao ?? '');
      if (descricaoClasse.length > 0) {
        partesClasse.push(encerrarResumo(descricaoClasse));
      }
      const kitClasse: string[] = [];
      const armasClasse = ficha.classe.armasIniciais
        .map(normalizarTextoResumo)
        .filter((item) => item.length > 0);
      if (armasClasse.length > 0) {
        kitClasse.push(`Armas iniciais: ${armasClasse.join(', ')}`);
      }
      const magiasClasse = ficha.classe.magiasIniciais
        .map(normalizarTextoResumo)
        .filter((item) => item.length > 0);
      if (magiasClasse.length > 0) {
        kitClasse.push(`Magias iniciais: ${magiasClasse.join(', ')}`);
      }
      if (kitClasse.length > 0) {
        partesClasse.push(encerrarResumo(kitClasse.join('; ')));
      }
      if (partesClasse.length > 0) {
        linhas.push(
          `Classe personalizada: ${encerrarResumo(
            cortarTextoResumo(partesClasse.join(' '), LIMITE_CLASSE_PERSONALIZADA_RESUMO),
          )}`,
        );
      }
    }
    linhas.push(
      `Atributos: ${ATRIBUTOS.map(
        (atributo) =>
          `${atributo.short} ${ficha.atributos[atributo.id]} (${formatarModificador(derived.modificadores[atributo.id])})`,
      ).join(', ')}.`,
    );
    const treinadas = PERICIAS.filter((pericia) => ficha.periciasTreinadas.includes(pericia.id));
    linhas.push(
      `Perícias treinadas: ${
        treinadas.length > 0
          ? treinadas
              .map((pericia) => `${pericia.label} ${formatarModificador(derived.bonusPericias[pericia.id])}`)
              .join(', ')
          : 'nenhuma'
      }.`,
    );
    linhas.push(`Condições: ${ficha.condicoes.length > 0 ? ficha.condicoes.join(', ') : 'nenhuma'}.`);
    linhas.push(
      `Inventário: ${
        ficha.inventario.length > 0
          ? ficha.inventario
              .map(
                (item) =>
                  `${item.nome}${item.quantidade > 1 ? ` x${item.quantidade}` : ''}${item.equipado ? ' (equipado)' : ''}`,
              )
              .join(', ')
          : 'vazio'
      }.`,
    );
  } else {
    linhas.push('Personagem: nenhum.');
    linhas.push('Condições: nenhuma.');
    linhas.push('Inventário: vazio.');
  }

  linhas.push(`Local atual: ${estado.localAtualId ?? 'desconhecido'}.`);

  const ativas = estado.missoes.filter((missao) => !missao.concluida);
  linhas.push(
    `Missões ativas: ${
      ativas.length > 0
        ? ativas.map((missao) => `${missao.id} (estágio ${missao.estagioAtualId ?? 'inicial'})`).join('; ')
        : 'nenhuma'
    }.`,
  );

  const relacoes = Object.entries(estado.relacoes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, relacao]) => `${id}=${relacao.disposicao}`);
  linhas.push(`Relações: ${relacoes.length > 0 ? relacoes.join(', ') : 'nenhuma'}.`);

  return linhas.join('\n');
}

export function criarRulesetD20Medio(rng: Rng = cryptoRng): Ruleset {
  return {
    id: D20_MEDIO_ID,
    versao: D20_MEDIO_VERSAO,
    atributos: ATRIBUTOS,
    pericias: PERICIAS,
    dificuldades: DIFICULDADES,

    derivar,

    prepararTeste,

    resolverTeste(pedido: CheckRequest, ficha: CharacterSheet, opcoes: CheckOptions = {}): CheckResult {
      const preparo = prepararTeste(pedido, ficha, opcoes);
      const usedRng = opcoes.rng ?? rng;
      const dados =
        preparo.modo === 'normal'
          ? [rolarD20(usedRng)]
          : [rolarD20(usedRng), rolarD20(usedRng)];
      const dado =
        preparo.modo === 'vantagem'
          ? Math.max(...dados)
          : preparo.modo === 'desvantagem'
            ? Math.min(...dados)
            : dados[0]!;

      const total = dado + preparo.bonus;
      const critico = dado === 20 ? 'sucesso' : dado === 1 ? 'falha' : null;
      const sucesso = dado === 20 ? true : dado === 1 ? false : total >= preparo.cd;

      return {
        ...preparo,
        dados,
        dado,
        total,
        sucesso,
        critico,
      };
    },

    aplicarEfeitos,
    resumirParaIA,
  };
}

/** Instância de produção do Ruleset, com RNG criptográfico. */
export const d20Medio: Ruleset = criarRulesetD20Medio();
