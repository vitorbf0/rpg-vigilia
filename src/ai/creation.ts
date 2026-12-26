import type { ClassOption } from '../content/schema';
import {
  LIMITE_APARENCIA,
  LIMITE_HISTORIA,
  validarTextoClassePersonalizada,
  type ClassePersonalizada,
} from '../game/character';
import { assertAIConfig, runStage, type AIResultMeta } from './client';
import { AIRequestError } from './errors';
import {
  buildCreationAppearancePrompt,
  buildCreationClassPrompt,
  buildCreationHistoryPrompt,
  buildCreationRepairPrompt,
} from './prompt';
import {
  buildCreationClassSchema,
  creationAppearanceSchema,
  creationHistorySchema,
} from './schema';
import type { AIConfig } from './types';

const CREATION_MAX_OUTPUT_TOKENS = 2048;
const CREATION_INVALID_MESSAGE = 'A resposta da IA de criação não seguiu o formato esperado.';
const CREATION_INVALID_HINT =
  'O jogo já tentou uma correção automática. Tente de novo ou escolha outro modelo nas configurações; você também pode preencher o campo manualmente.';

export interface CreationTextoData {
  texto: string;
}

export interface CreationTextoResult {
  data: CreationTextoData;
  meta: AIResultMeta;
}

export interface CreationClassInput {
  texto: string;
  classes: readonly ClassOption[];
}

export interface CreationClassResult {
  data: ClassePersonalizada;
  meta: AIResultMeta;
}

function validarTextoRefinamento(texto: string, limite: number, campo: string): AIRequestError | null {
  const limpo = texto.trim();
  if (limpo.length < 2 || limpo.length > limite) {
    return new AIRequestError(
      'bad_request',
      `${campo} deve ter de 2 a ${limite} caracteres.`,
      {
        hint: 'Escreva uma ideia curta e tente novamente; você também pode continuar sem IA.',
      },
    );
  }
  return null;
}

const CREATION_OPTIONS = {
  maxOutputTokens: CREATION_MAX_OUTPUT_TOKENS,
  invalidMessage: CREATION_INVALID_MESSAGE,
  invalidHint: CREATION_INVALID_HINT,
} as const;

/**
 * Interpreta o texto de aparência digitado pelo jogador e devolve uma versão
 * narrativa validada (até 250 caracteres). Nada é aplicado sem confirmação.
 */
export async function interpretarAparenciaComIA(
  configInput: AIConfig,
  texto: string,
): Promise<CreationTextoResult> {
  const config = assertAIConfig(configInput);
  const erro = validarTextoRefinamento(texto, LIMITE_APARENCIA, 'O texto de aparência');
  if (erro) {
    throw erro;
  }

  const prompt = buildCreationAppearancePrompt(texto);
  return runStage(
    config,
    prompt,
    creationAppearanceSchema,
    (originalUser, previousRawOutput, validationIssues) =>
      buildCreationRepairPrompt({
        system: prompt.system,
        originalUser,
        previousRawOutput,
        validationIssues,
        formatInstruction: `Responda apenas com {"texto":"..."} em português do Brasil, com até ${LIMITE_APARENCIA} caracteres.`,
      }),
    CREATION_OPTIONS,
  );
}

/**
 * Interpreta o texto de história digitado pelo jogador e devolve uma versão
 * narrativa validada (até 600 caracteres). Nada é aplicado sem confirmação.
 */
export async function interpretarHistoriaComIA(
  configInput: AIConfig,
  texto: string,
): Promise<CreationTextoResult> {
  const config = assertAIConfig(configInput);
  const erro = validarTextoRefinamento(texto, LIMITE_HISTORIA, 'O texto de história');
  if (erro) {
    throw erro;
  }

  const prompt = buildCreationHistoryPrompt(texto);
  return runStage(
    config,
    prompt,
    creationHistorySchema,
    (originalUser, previousRawOutput, validationIssues) =>
      buildCreationRepairPrompt({
        system: prompt.system,
        originalUser,
        previousRawOutput,
        validationIssues,
        formatInstruction: `Responda apenas com {"texto":"..."} em português do Brasil, com até ${LIMITE_HISTORIA} caracteres.`,
      }),
    CREATION_OPTIONS,
  );
}

/**
 * Interpreta um conceito de classe personalizada e devolve uma proposta
 * narrativa completa (nome, descrição, armas/magias iniciais e pacote base).
 * A mecânica continua vindo do Ruleset; o jogador precisa confirmar antes de
 * qualquer campo ser preenchido.
 */
export async function interpretarClassePersonalizadaComIA(
  configInput: AIConfig,
  input: CreationClassInput,
): Promise<CreationClassResult> {
  const config = assertAIConfig(configInput);

  const erroTexto = validarTextoClassePersonalizada(input.texto);
  if (erroTexto) {
    throw new AIRequestError('bad_request', erroTexto, {
      hint: 'Descreva a classe em uma frase curta; você também pode gerar a classe localmente.',
    });
  }
  if (input.classes.length === 0) {
    throw new AIRequestError(
      'bad_request',
      'Nenhuma classe base disponível para interpretar a classe personalizada.',
      { hint: 'Escolha uma das classes disponíveis ou tente novamente.' },
    );
  }

  const prompt = buildCreationClassPrompt(input.texto, input.classes);
  return runStage(
    config,
    prompt,
    buildCreationClassSchema(input.classes),
    (originalUser, previousRawOutput, validationIssues) =>
      buildCreationRepairPrompt({
        system: prompt.system,
        originalUser,
        previousRawOutput,
        validationIssues,
        formatInstruction:
          'Responda apenas com o objeto JSON da proposta, usando um pacoteId válido, 1 a 4 armas e 0 a 4 magias dentro dos limites.',
      }),
    CREATION_OPTIONS,
  );
}
