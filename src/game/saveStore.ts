import type { ChronicleTurn } from '../app/types';
import { migrarSave } from './migrations';
import { D20_MEDIO_ID, D20_MEDIO_VERSAO } from './rules/d20Medio';
import {
  campaignSaveSchema,
  LIMITE_TEXTO_RESUMO,
  type CampaignResumo,
  type CampaignSave,
  type RulesetRef,
} from './schema';

export { LIMITE_TEXTO_RESUMO };

/** Chave dedicada da única partida ativa; nunca compartilhada com prefs ou keyStore. */
export const SAVE_STORAGE_KEY = 'vigilia.save.active.v1';

/** Limites operacionais: ~1,5 MiB para gravar e ~2 MiB para importar arquivos. */
export const LIMITE_SAVE_BYTES = 1_572_864;
export const LIMITE_IMPORT_BYTES = 2_097_152;

/** Compactação determinística da crônica (Q-009): sem chamada de IA. */
export const LIMITE_TURNOS_CRONICA = 40;
export const LIMITE_CARACTERES_CRONICA = 60_000;
export const TURNOS_RECENTES_MANTIDOS = 20;

export const RULESET_SUPORTADO = {
  id: D20_MEDIO_ID,
  versao: D20_MEDIO_VERSAO,
} as const;

export interface StorageLike {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
  removeItem(chave: string): void;
}

export type ResultadoLeituraSave =
  | { status: 'ok'; save: CampaignSave }
  | { status: 'corrompido'; mensagem: string }
  | { status: 'versao_futura'; versao: number; versaoSuportada: number; mensagem: string }
  | { status: 'versao_desconhecida'; versao: number; mensagem: string }
  | { status: 'invalido'; erros: string[]; mensagem: string }
  | { status: 'incompativel'; ruleset: RulesetRef; mensagem: string };

export type ResultadoImportacaoSave =
  | ResultadoLeituraSave
  | { status: 'grande_demais'; bytes: number; limite: number; mensagem: string };

export type ResultadoCarregamentoSave =
  | ResultadoLeituraSave
  | { status: 'vazio' }
  | { status: 'indisponivel'; mensagem: string };

export type ResultadoGravacaoSave =
  | { status: 'ok'; salvoEm: string; bytes: number }
  | { status: 'invalido'; erros: string[]; mensagem: string }
  | { status: 'grande_demais'; bytes: number; limite: number; mensagem: string }
  | { status: 'indisponivel'; motivo: 'quota' | 'armazenamento'; mensagem: string };

export type ResultadoLimpezaSave =
  | { status: 'ok' }
  | { status: 'indisponivel'; mensagem: string };

export interface ResultadoCompactacao {
  save: CampaignSave;
  compactou: boolean;
  aviso: string | null;
  turnosCompactados: number;
}

export interface OpcoesImportacao {
  /** Tamanho real do arquivo em bytes (ex.: `File.size`); se ausente, mede o texto. */
  tamanhoBytes?: number;
}

function obterStoragePadrao(): StorageLike | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function medirBytes(texto: string): number {
  return new TextEncoder().encode(texto).length;
}

function descreverErrosValidacao(error: unknown): string[] {
  if (typeof error === 'object' && error !== null && 'issues' in error) {
    const issues = (error as { issues?: unknown }).issues;
    if (Array.isArray(issues)) {
      const erros: string[] = [];
      for (const issue of issues) {
        if (typeof issue !== 'object' || issue === null) {
          erros.push(String(issue));
          continue;
        }
        const registro = issue as { path?: unknown; message?: unknown };
        const caminho = Array.isArray(registro.path) ? registro.path.map(String).join('.') : '';
        const mensagem = typeof registro.message === 'string' ? registro.message : 'Valor inválido.';
        erros.push(caminho ? `${caminho}: ${mensagem}` : mensagem);
      }
      if (erros.length > 0) {
        return erros;
      }
    }
  }
  if (error instanceof Error) {
    return [error.message];
  }
  return ['O save não passou na validação.'];
}

function verificarCompatibilidadeRuleset(
  ruleset: RulesetRef,
): { ok: true } | { ok: false; mensagem: string } {
  if (ruleset.id !== RULESET_SUPORTADO.id) {
    return {
      ok: false,
      mensagem: `Esta campanha usa um conjunto de regras desconhecido (${ruleset.id} ${ruleset.versao}).`,
    };
  }
  if (ruleset.versao !== RULESET_SUPORTADO.versao) {
    return {
      ok: false,
      mensagem: `Esta campanha foi salva com uma versão não suportada de ${ruleset.id} (${ruleset.versao}; esta versão suporta ${RULESET_SUPORTADO.versao}).`,
    };
  }
  return { ok: true };
}

function interpretarTextoDeSave(texto: string): ResultadoLeituraSave {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { status: 'corrompido', mensagem: 'O conteúdo não contém um JSON válido.' };
  }

  const migrado = migrarSave(bruto);
  switch (migrado.status) {
    case 'invalido':
      return {
        status: 'invalido',
        erros: migrado.erros,
        mensagem: 'O save contém dados inválidos ou incompletos.',
      };
    case 'versao_futura':
      return {
        status: 'versao_futura',
        versao: migrado.versao,
        versaoSuportada: migrado.versaoSuportada,
        mensagem: `Esta campanha foi salva em uma versão mais nova do Vigília (versão ${migrado.versao}; esta versão suporta até a ${migrado.versaoSuportada}). Atualize o app para continuar.`,
      };
    case 'versao_desconhecida':
      return {
        status: 'versao_desconhecida',
        versao: migrado.versao,
        mensagem: `Esta campanha usa uma versão de save desconhecida (${migrado.versao}).`,
      };
    case 'ok': {
      const compatibilidade = verificarCompatibilidadeRuleset(migrado.save.ruleset);
      if (!compatibilidade.ok) {
        return {
          status: 'incompativel',
          ruleset: migrado.save.ruleset,
          mensagem: compatibilidade.mensagem,
        };
      }
      return { status: 'ok', save: migrado.save };
    }
  }
}

export function carregarSave(
  storage: StorageLike | null = obterStoragePadrao(),
): ResultadoCarregamentoSave {
  if (!storage) {
    return {
      status: 'indisponivel',
      mensagem: 'Não foi possível acessar o armazenamento local deste navegador.',
    };
  }

  let bruto: string | null;
  try {
    bruto = storage.getItem(SAVE_STORAGE_KEY);
  } catch {
    return {
      status: 'indisponivel',
      mensagem: 'Não foi possível acessar o armazenamento local deste navegador.',
    };
  }

  if (bruto === null) {
    return { status: 'vazio' };
  }
  if (typeof bruto !== 'string') {
    return { status: 'corrompido', mensagem: 'O conteúdo do save não é texto.' };
  }
  return interpretarTextoDeSave(bruto);
}

function ehErroDeQuota(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const registro = error as { name?: unknown; code?: unknown; message?: unknown };
  return (
    registro.name === 'QuotaExceededError' ||
    registro.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    registro.code === 22 ||
    registro.code === 1014 ||
    (typeof registro.message === 'string' && /quota/i.test(registro.message))
  );
}

export function gravarSave(
  save: CampaignSave,
  storage: StorageLike | null = obterStoragePadrao(),
): ResultadoGravacaoSave {
  const validacao = campaignSaveSchema.safeParse(save);
  if (!validacao.success) {
    return {
      status: 'invalido',
      erros: descreverErrosValidacao(validacao.error),
      mensagem: 'O save contém dados inválidos e não foi gravado.',
    };
  }

  const serializado = JSON.stringify(validacao.data);
  const bytes = medirBytes(serializado);
  if (bytes > LIMITE_SAVE_BYTES) {
    return {
      status: 'grande_demais',
      bytes,
      limite: LIMITE_SAVE_BYTES,
      mensagem: 'O save ultrapassa o limite de 1,5 MiB e não foi gravado. Exporte e inicie uma nova campanha.',
    };
  }

  if (!storage) {
    return {
      status: 'indisponivel',
      motivo: 'armazenamento',
      mensagem:
        'O armazenamento local está indisponível neste navegador. A campanha continua aberta, mas não será salva automaticamente.',
    };
  }

  try {
    storage.setItem(SAVE_STORAGE_KEY, serializado);
  } catch (error) {
    if (ehErroDeQuota(error)) {
      return {
        status: 'indisponivel',
        motivo: 'quota',
        mensagem:
          'O armazenamento local está cheio. Exporte a campanha e libere espaço para continuar salvando.',
      };
    }
    return {
      status: 'indisponivel',
      motivo: 'armazenamento',
      mensagem:
        'O armazenamento local está indisponível neste navegador. A campanha continua aberta, mas não será salva automaticamente.',
    };
  }

  return { status: 'ok', salvoEm: new Date().toISOString(), bytes };
}

export function limparSave(
  storage: StorageLike | null = obterStoragePadrao(),
): ResultadoLimpezaSave {
  if (!storage) {
    return {
      status: 'indisponivel',
      mensagem: 'Não foi possível acessar o armazenamento local deste navegador.',
    };
  }
  try {
    storage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    return {
      status: 'indisponivel',
      mensagem: 'Não foi possível limpar o save no armazenamento local.',
    };
  }
  return { status: 'ok' };
}

export function nomeArquivoExportacao(
  save: Pick<CampaignSave, 'id' | 'atualizadaEm'>,
): string {
  const idSeguro = save.id.replace(/[^a-zA-Z0-9._-]+/g, '-') || 'campanha';
  const data = save.atualizadaEm.slice(0, 10);
  return `vigilia-${idSeguro}-${data}.json`;
}

/**
 * Gera o JSON formatado do save. O schema estrito garante que apenas campos do
 * contrato sejam exportados — configurações e chave de IA nunca fazem parte.
 */
export function exportarSave(save: CampaignSave): string {
  const validado = campaignSaveSchema.parse(save);
  return JSON.stringify(validado, null, 2);
}

export function importarSave(
  conteudo: string,
  opcoes: OpcoesImportacao = {},
): ResultadoImportacaoSave {
  if (typeof conteudo !== 'string') {
    return {
      status: 'invalido',
      erros: ['O arquivo não contém texto.'],
      mensagem: 'O arquivo escolhido não contém um save em texto.',
    };
  }

  const bytes =
    typeof opcoes.tamanhoBytes === 'number' && Number.isFinite(opcoes.tamanhoBytes)
      ? Math.max(0, opcoes.tamanhoBytes)
      : medirBytes(conteudo);

  if (bytes > LIMITE_IMPORT_BYTES) {
    return {
      status: 'grande_demais',
      bytes,
      limite: LIMITE_IMPORT_BYTES,
      mensagem: 'O arquivo ultrapassa o limite de 2 MiB para importação.',
    };
  }

  const resultado = interpretarTextoDeSave(conteudo);
  if (resultado.status !== 'ok') {
    return resultado;
  }

  const bytesSave = medirBytes(JSON.stringify(resultado.save));
  if (bytesSave > LIMITE_SAVE_BYTES) {
    return {
      status: 'grande_demais',
      bytes: bytesSave,
      limite: LIMITE_SAVE_BYTES,
      mensagem:
        'O backup ultrapassa o limite de 1,5 MiB para uso como campanha ativa e não foi importado.',
    };
  }

  return resultado;
}

function normalizarTextoCompacto(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function truncarTextoResumo(texto: string, limite: number): string {
  if (texto.length <= limite) {
    return texto;
  }
  return `${texto.slice(0, limite - 1).trimEnd()}…`;
}

function resumirTurnoCompactado(turno: ChronicleTurn, numero: number): string {
  const acao = truncarTextoResumo(normalizarTextoCompacto(turno.action), 120);
  const narrativa = truncarTextoResumo(
    normalizarTextoCompacto(turno.outcome?.narracao ?? turno.decision?.narracao ?? ''),
    240,
  );
  return narrativa.length > 0
    ? `Turno ${numero}: ${acao} — ${narrativa}`
    : `Turno ${numero}: ${acao}`;
}

export function contarCaracteresTranscricao(transcricao: readonly ChronicleTurn[]): number {
  return JSON.stringify(transcricao).length;
}

/**
 * Compacta a crônica de forma pura e determinística quando passa de 40 turnos
 * ou de 60 mil caracteres (JSON da transcrição): remove os turnos mais antigos
 * para manter os 20 mais recentes e acumula um resumo textual limitado a 12 mil
 * caracteres. Nunca exclui histórico em silêncio: retorna `aviso` para a UI.
 */
export function compactarTurnos(save: CampaignSave): ResultadoCompactacao {
  const totalAnterior = save.resumo?.turnosCompactados ?? 0;
  const transcricao = save.transcricao;
  const precisaCompactar =
    transcricao.length > LIMITE_TURNOS_CRONICA ||
    contarCaracteresTranscricao(transcricao) > LIMITE_CARACTERES_CRONICA;

  if (!precisaCompactar) {
    return { save, compactou: false, aviso: null, turnosCompactados: totalAnterior };
  }

  const manter = Math.min(TURNOS_RECENTES_MANTIDOS, transcricao.length);
  const quantidadeRemover = transcricao.length - manter;
  if (quantidadeRemover <= 0) {
    return { save, compactou: false, aviso: null, turnosCompactados: totalAnterior };
  }

  const removidos = transcricao.slice(0, quantidadeRemover);
  const recentes = transcricao.slice(quantidadeRemover);
  const linhas = removidos.map((turno, indice) =>
    resumirTurnoCompactado(turno, totalAnterior + indice + 1),
  );
  const textoAnterior = save.resumo?.texto ?? '';
  const textoCompleto = [textoAnterior, ...linhas].filter((parte) => parte.length > 0).join('\n');
  const texto =
    textoCompleto.length > LIMITE_TEXTO_RESUMO
      ? `…${textoCompleto
          .slice(textoCompleto.length - (LIMITE_TEXTO_RESUMO - 1))
          .trimStart()}`
      : textoCompleto;

  const totalCompactados = totalAnterior + removidos.length;
  const resumo: CampaignResumo = {
    texto,
    turnosCompactados: totalCompactados,
    atualizadoEm: save.atualizadaEm,
  };
  const aviso = `${removidos.length} ${
    removidos.length === 1 ? 'turno antigo foi compactado' : 'turnos antigos foram compactados'
  } em um resumo para manter a crônica leve. Os ${recentes.length} turnos mais recentes continuam completos.`;

  return {
    save: { ...save, transcricao: recentes, resumo },
    compactou: true,
    aviso,
    turnosCompactados: totalCompactados,
  };
}
