import { campaignSaveSchema, SAVE_SCHEMA_VERSION, type CampaignSave } from './schema';

/** Migrador puro de uma versão N para N+1; recebe e devolve dados JSON clonados. */
export type SaveMigrator = (save: Record<string, unknown>) => unknown;

export interface MigrarSaveOpcoes {
  /** Versão alvo; padrão é a versão atual suportada pelo app. */
  versaoAtual?: number;
  /** Cadeia de migradores indexada pela versão de origem (vN → vN+1). */
  migracoes?: Readonly<Record<number, SaveMigrator>>;
  /** Validação final injetável (testes de cadeia); padrão é o schema v1. */
  validar?: (dados: unknown) => CampaignSave;
}

export type ResultadoMigracao =
  | { status: 'ok'; save: CampaignSave }
  | { status: 'invalido'; erros: string[] }
  | { status: 'versao_futura'; versao: number; versaoSuportada: number }
  | { status: 'versao_desconhecida'; versao: number };

/** Na 1C o v1 é o primeiro save público; ainda não há migradores reais. */
export const SAVE_MIGRATIONS: Readonly<Record<number, SaveMigrator>> = {};

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function extrairErros(error: unknown): string[] {
  if (ehObjeto(error) && Array.isArray(error.issues)) {
    const erros: string[] = [];
    for (const issue of error.issues) {
      if (!ehObjeto(issue)) {
        erros.push(String(issue));
        continue;
      }
      const caminho = Array.isArray(issue.path) ? issue.path.map(String).join('.') : '';
      const mensagem = typeof issue.message === 'string' ? issue.message : 'Valor inválido.';
      erros.push(caminho ? `${caminho}: ${mensagem}` : mensagem);
    }
    if (erros.length > 0) {
      return erros;
    }
  }
  if (error instanceof Error) {
    return [error.message];
  }
  return ['O save não passou na validação.'];
}

function clonarObjeto(objeto: Record<string, unknown>): Record<string, unknown> {
  try {
    return structuredClone(objeto);
  } catch {
    throw new Error('Não foi possível copiar os dados do save.');
  }
}

function validarPadrao(dados: unknown): CampaignSave {
  return campaignSaveSchema.parse(dados);
}

/**
 * Valida e migra um save bruto (JSON já parseado) até a versão atual.
 * Nunca muta a entrada. Recusa versões futuras/desconhecidas e arquivos
 * inválidos com resultado discriminado, sem alterar dados silenciosamente.
 */
export function migrarSave(bruto: unknown, opcoes: MigrarSaveOpcoes = {}): ResultadoMigracao {
  const versaoAtual = opcoes.versaoAtual ?? SAVE_SCHEMA_VERSION;
  const migracoes = opcoes.migracoes ?? SAVE_MIGRATIONS;
  const validar = opcoes.validar ?? validarPadrao;

  if (!ehObjeto(bruto)) {
    return { status: 'invalido', erros: ['O conteúdo do save precisa ser um objeto JSON.'] };
  }

  const versao = bruto.schemaVersion;
  if (typeof versao !== 'number' || !Number.isInteger(versao)) {
    return { status: 'invalido', erros: ['schemaVersion: deve ser um número inteiro.'] };
  }
  if (versao > versaoAtual) {
    return { status: 'versao_futura', versao, versaoSuportada: versaoAtual };
  }
  if (versao < 1) {
    return { status: 'versao_desconhecida', versao };
  }

  let dados: Record<string, unknown>;
  try {
    dados = clonarObjeto(bruto);
  } catch (error) {
    return { status: 'invalido', erros: extrairErros(error) };
  }

  let versaoCorrente = versao;
  while (versaoCorrente < versaoAtual) {
    const migrador = migracoes[versaoCorrente];
    if (!migrador) {
      return { status: 'versao_desconhecida', versao };
    }

    let migrado: unknown;
    try {
      migrado = migrador(dados);
    } catch (error) {
      return { status: 'invalido', erros: extrairErros(error) };
    }

    if (!ehObjeto(migrado)) {
      return {
        status: 'invalido',
        erros: [`A migração v${versaoCorrente} → v${versaoCorrente + 1} não devolveu um objeto.`],
      };
    }
    if (migrado.schemaVersion !== versaoCorrente + 1) {
      return {
        status: 'invalido',
        erros: [
          `A migração v${versaoCorrente} → v${versaoCorrente + 1} não incrementou schemaVersion.`,
        ],
      };
    }

    dados = migrado;
    versaoCorrente += 1;
  }

  try {
    const validado = validar(dados);
    if (!ehObjeto(validado)) {
      return { status: 'invalido', erros: ['O save validado não é um objeto.'] };
    }
    return { status: 'ok', save: validado };
  } catch (error) {
    return { status: 'invalido', erros: extrairErros(error) };
  }
}
