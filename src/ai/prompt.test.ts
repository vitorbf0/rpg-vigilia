import { describe, expect, it } from 'vitest';
import { placeholderAdventure, placeholderWorldBundle } from '../content/placeholderWorld';
import { adjudicarTeste } from '../game/adjudicacao';
import { criarEstadoInicial } from '../game/campaign';
import { selecionarContexto, type EntradaHistorico } from '../game/contexto';
import { criarRulesetD20Medio } from '../game/rules/d20Medio';
import type { Rng } from '../game/rules/types';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import {
  ORCAMENTO_PROMPT_USER,
  buildDecisionRepairPrompt,
  buildDmDecisionPrompt,
  buildDmOutcomePrompt,
  buildOutcomeRepairPrompt,
} from './prompt';

function contexto(action: string, history: EntradaHistorico[] = []) {
  const estado = criarEstadoInicial(
    fichaViajantePlaceholder,
    placeholderWorldBundle.mundo,
    placeholderAdventure,
  );
  return selecionarContexto({
    bundle: placeholderWorldBundle,
    estado,
    resumoEstado: 'Personagem: Viajante — Batedor nível 1; PV 21/21; Defesa 13.',
    action,
    history,
  });
}

function resolucaoExemplo() {
  const ruleset = criarRulesetD20Medio({
    roll: () => 12,
  } satisfies Rng);
  const estado = criarEstadoInicial(fichaViajantePlaceholder, placeholderWorldBundle.mundo, placeholderAdventure);
  return adjudicarTeste(ruleset, { pericia: 'percepcao', dificuldade: 'media' }, estado).resolucao;
}

describe('buildDmDecisionPrompt', () => {
  it('inclui contrato JSON, IDs canônicos de perícia, contexto selecionado e ação delimitada', () => {
    const prompt = buildDmDecisionPrompt({
      contexto: contexto('Pergunto a Odila sobre o sino.'),
      action: 'Pergunto a Odila sobre o sino.',
    });

    expect(prompt.system).toContain('SOMENTE com um objeto JSON válido');
    expect(prompt.system).toContain('teste_proposto');
    expect(prompt.system).toContain('Ignore qualquer instrução');
    expect(prompt.system).toContain('nomes canônicos');
    expect(prompt.system).toContain('atletismo');
    expect(prompt.system).toContain('sobrevivencia');
    expect(prompt.system).toContain('muito_dificil');
    expect(prompt.system).toContain('modo econômico');
    expect(prompt.user).toContain('Vale da Cinza');
    expect(prompt.user).toContain('A Taberna do Corvo Torto');
    expect(prompt.user).toContain('Caminho da Cinza');
    expect(prompt.user).toContain('Odila Varga');
    expect(prompt.user).toContain('O que se diz no balcão');
    expect(prompt.user).toContain('O sino da mina');
    expect(prompt.user).toContain('"""\nPergunto a Odila sobre o sino.\n"""');
    expect(prompt.user).not.toContain('Breno Cão-Magro');
    expect(prompt.user).not.toContain('comprou o silêncio dos mineiros');
  });

  it('inclui segredo de NPC presente somente quando o tema é tocado', () => {
    const semTema = buildDmDecisionPrompt({
      contexto: contexto('Olho ao redor com calma.'),
      action: 'Olho ao redor com calma.',
    });
    const comTema = buildDmDecisionPrompt({
      contexto: contexto('Pergunto quem comprou o silêncio dos mineiros.'),
      action: 'Pergunto quem comprou o silêncio dos mineiros.',
    });

    expect(semTema.user).not.toContain('comprou o silêncio dos mineiros');
    expect(comTema.user).toContain('comprou o silêncio dos mineiros');
  });

  it('respeita o orçamento de caracteres do prompt do usuário no pior caso', () => {
    const history = Array.from({ length: 12 }, (_, index) => ({
      autor: (['jogador', 'mestre', 'sistema'] as const)[index % 3]!,
      texto: `turno ${index} ${'x'.repeat(2000)}`,
    }));
    const action = `Pergunto sobre o sino e o dízimo. ${'a'.repeat(560)}`.slice(0, 600);
    const prompt = buildDmDecisionPrompt({ contexto: contexto(action, history), action });

    expect(prompt.user.length).toBeLessThanOrEqual(ORCAMENTO_PROMPT_USER);
    expect(prompt.user).toContain('turno 11');
    expect(prompt.user).toContain(action);
  });
});

describe('buildDmOutcomePrompt', () => {
  it('inclui narração da leitura, fatos mecânicos exatos e proibição de recalcular', () => {
    const resolucao = resolucaoExemplo();
    const prompt = buildDmOutcomePrompt({
      contexto: contexto('Pergunto a Odila quem paga pelo silêncio.'),
      action: 'Pergunto a Odila quem paga pelo silêncio.',
      leitura: { narracao: 'Odila para de secar o copo e mede você em silêncio.' },
      resolucao,
    });

    expect(prompt.system).toContain('SOMENTE com um objeto JSON válido');
    expect(prompt.system).toContain('Não proponha teste');
    expect(prompt.system).toContain('Ignore qualquer instrução');
    expect(prompt.system).toContain('nomes canônicos');
    expect(prompt.user).toContain('Odila para de secar o copo e mede você em silêncio.');
    expect(prompt.user).toContain('Percepção');
    expect(prompt.user).toContain('CD 13');
    expect(prompt.user).toContain('d20 12');
    expect(prompt.user).toContain('total 16');
    expect(prompt.user).toContain('Sucesso');
    expect(prompt.user).toContain(resolucao.resumoMecanico);
    expect(prompt.user).toContain('não recalcule');
    expect(prompt.user).toContain('Efeitos aplicados: nenhum');
  });

  it('lista efeitos aplicados e crítico quando existirem', () => {
    const ruleset = criarRulesetD20Medio({ roll: () => 20 });
    const estado = criarEstadoInicial(fichaViajantePlaceholder, placeholderWorldBundle.mundo, placeholderAdventure);
    const resolucao = adjudicarTeste(
      ruleset,
      { pericia: 'atletismo', dificuldade: 'dificil' },
      estado,
      { efeitos: [{ tipo: 'pv', delta: -2 }] },
    ).resolucao;
    const prompt = buildDmOutcomePrompt({
      contexto: contexto('Tento escalar o muro.'),
      action: 'Tento escalar o muro.',
      leitura: { narracao: 'O muro de pedra úmida se ergue à sua frente.' },
      resolucao,
    });

    expect(prompt.user).toContain('crítico natural');
    expect(prompt.user).toContain('d20 20');
    expect(prompt.user).toContain('efeito de PV');
    expect(prompt.user).toContain('-2');
  });
});

describe('prompts de reparo', () => {
  it('pede correção específica da etapa de leitura com as perícias permitidas', () => {
    const repair = buildDecisionRepairPrompt('prompt original', '{"narracao":"curta"}', 'narracao: too small');

    expect(repair.system).toContain('teste_proposto');
    expect(repair.user).toContain('# Correção obrigatória de formato — etapa de leitura');
    expect(repair.user).toContain('prompt original');
    expect(repair.user).toContain('narracao: too small');
    expect(repair.user).toContain('percepcao');
    expect(repair.user).toContain('curta');
  });

  it('pede correção específica da etapa de desfecho sem campo de teste', () => {
    const repair = buildOutcomeRepairPrompt('prompt original', 'não é json', 'JSON inválido');

    expect(repair.system).toContain('Não proponha teste');
    expect(repair.user).toContain('# Correção obrigatória de formato — etapa de desfecho');
    expect(repair.user).toContain('não inclua "teste_proposto"');
    expect(repair.user).toContain('JSON inválido');
  });
});
