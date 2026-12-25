import type { CampaignState } from './schema';
import type { CheckPreparation, CheckRequest, CheckResult, EfeitoMecanico, Rng } from './rules/types';
import type { Ruleset } from './rules/d20Medio';
import { DIFICULDADES, formatarModificador } from './rules/catalog';

/** Resultado completo de uma adjudicação: fato mecânico do Ruleset + resumo e efeitos. */
export interface ResolucaoTeste extends CheckResult {
  resumoMecanico: string;
  efeitosAplicados: EfeitoMecanico[];
}

export interface AdjudicacaoOpcoes {
  rng?: Rng;
  /** Fontes de vantagem decididas pelo Ruleset a partir do estado (nunca pela IA). */
  vantagens?: number;
  desvantagens?: number;
  /** Efeitos determinísticos; vazio na 1B até a Fase 2 (Q-008). */
  efeitos?: readonly EfeitoMecanico[];
}

export interface ResultadoAdjudicacao {
  resolucao: ResolucaoTeste;
  estado: CampaignState;
}

function rotuloDificuldade(resultado: CheckResult): string {
  return DIFICULDADES.find((item) => item.id === resultado.dificuldade)?.label.toLowerCase() ?? resultado.dificuldade;
}

/** Texto mecânico determinístico, curto e em pt-BR; nunca depende da IA. */
export function resumirTeste(resultado: CheckResult): string {
  const dadosTexto =
    resultado.modo === 'normal'
      ? `d20 ${resultado.dado}`
      : `dados ${resultado.dados.join(' e ')}, escolhido ${resultado.dado} (${resultado.modo})`;
  const proficienciaTexto =
    resultado.proficiencia > 0
      ? ` ${formatarModificador(resultado.proficiencia)} (proficiência)`
      : '';
  const desfecho = resultado.sucesso ? 'Sucesso' : 'Falha';
  const critico =
    resultado.critico === 'sucesso'
      ? ' (crítico natural)'
      : resultado.critico === 'falha'
        ? ' (falha crítica)'
        : '';

  return `Teste de ${resultado.periciaLabel} (dificuldade ${rotuloDificuldade(resultado)}, CD ${resultado.cd}): ${dadosTexto} ${formatarModificador(resultado.modificador)} (modificador)${proficienciaTexto} = total ${resultado.total} — ${desfecho}${critico}.`;
}

/**
 * Deriva os dados exibidos antes da rolagem (perícia, CD, modificador, modo)
 * sem rolar nem consumir RNG. A mesma fonte alimenta `resolverTeste`.
 */
export function prepararAdjudicacao(
  ruleset: Ruleset,
  pedido: CheckRequest,
  estado: CampaignState,
  opcoes: Pick<AdjudicacaoOpcoes, 'vantagens' | 'desvantagens'> = {},
): CheckPreparation {
  if (!estado.personagem) {
    throw new Error('Não há personagem na campanha para preparar o teste.');
  }
  return ruleset.prepararTeste(pedido, estado.personagem, {
    vantagens: opcoes.vantagens,
    desvantagens: opcoes.desvantagens,
  });
}

/**
 * Resolve um teste proposto: o Ruleset valida/rola, o resultado é resumido e
 * `aplicarEfeitos` é chamado exatamente uma vez (mesmo com lista vazia).
 */
export function adjudicarTeste(
  ruleset: Ruleset,
  pedido: CheckRequest,
  estado: CampaignState,
  opcoes: AdjudicacaoOpcoes = {},
): ResultadoAdjudicacao {
  if (!estado.personagem) {
    throw new Error('Não há personagem na campanha para resolver o teste.');
  }

  const resultado = ruleset.resolverTeste(pedido, estado.personagem, {
    rng: opcoes.rng,
    vantagens: opcoes.vantagens,
    desvantagens: opcoes.desvantagens,
  });
  const efeitos = [...(opcoes.efeitos ?? [])];
  const resumoMecanico = resumirTeste(resultado);
  const proximoEstado = ruleset.aplicarEfeitos(estado, efeitos);

  return {
    resolucao: {
      ...resultado,
      resumoMecanico,
      efeitosAplicados: efeitos,
    },
    estado: proximoEstado,
  };
}
