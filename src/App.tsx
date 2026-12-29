import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clearAISettings, loadAISettings, saveAISettings, type LoadedAISettings } from './ai/keyStore';
import { criarNarradorIA } from './ai/narrator';
import type { DmSuggestion } from './ai/schema';
import type { AIConfig } from './ai/types';
import { carregarPreferencias, salvarPreferencias, type Preferencias } from './app/prefs';
import {
  criarTurno,
  executarEtapaDesfecho,
  executarEtapaLeitura,
  modoDePreferencia,
  resolverRolagem,
  type DependenciasTurno,
  type Narrador,
} from './app/turn';
import type { ChronicleTurn, PendingAction } from './app/types';
import { AdventureRail } from './components/AdventureRail';
import { CampaignPanel } from './components/CampaignPanel';
import { CharacterCreation } from './components/CharacterCreation';
import { Chronicle } from './components/Chronicle';
import { ComposerDock, type EtapaCarregamento } from './components/ComposerDock';
import { IconAlert, IconWifiOff } from './components/Icons';
import { SettingsPanel } from './components/SettingsPanel';
import { SheetPanel } from './components/SheetPanel';
import { TopBar, type SaveIndicatorState } from './components/TopBar';
import { UpdateBanner } from './components/UpdateBanner';
import { placeholderWorldBundle } from './content/placeholderWorld';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { prepararAdjudicacao } from './game/adjudicacao';
import type { CharacterSheet } from './game/character';
import { criarLexicoDestaque } from './game/destaqueNarrativo';
import { d20Medio } from './game/rules/d20Medio';
import type { CheckRequest } from './game/rules/types';
import {
  carregarSave,
  compactarTurnos,
  exportarSave,
  gravarSave,
  limparSave,
  nomeArquivoExportacao,
} from './game/saveStore';
import type { CampaignSave, CampaignState } from './game/schema';
import {
  atualizarCampanha,
  bundleDaCampanha,
  criarNovaCampanha,
  rulesetDaCampanha,
} from './game/session';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { useMediaQuery } from './hooks/useMediaQuery';

type MobilePanel = 'adventure' | 'sheet' | null;

type CampaignDialog = 'menu' | 'confirm-new' | null;

type SaveIssueStatus =
  | 'corrompido'
  | 'versao_futura'
  | 'versao_desconhecida'
  | 'invalido'
  | 'incompativel'
  | 'indisponivel';

interface SaveIssue {
  status: SaveIssueStatus;
  mensagem: string;
  detalhes: string[];
}

interface EtapaEmExecucao {
  turnId: string;
  etapa: 'leitura' | 'desfecho';
  token: number;
}

function baixarArquivoJson(nome: string, conteudo: string): void {
  const blob = new Blob([conteudo], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function createTurnId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // Contextos não seguros podem não expor randomUUID; usa o fallback abaixo.
    }
  }
  return `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createCampaignId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return `partida-${crypto.randomUUID()}`;
    } catch {
      // Contextos não seguros podem não expor randomUUID; usa o fallback abaixo.
    }
  }
  return `partida-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function turnoEmAndamento(turns: readonly ChronicleTurn[]): boolean {
  return turns.some(
    (turn) =>
      turn.phase === 'pendente-leitura' ||
      turn.phase === 'pendente-rolagem' ||
      turn.phase === 'pendente-desfecho',
  );
}

const NARRADOR_INDISPONIVEL: Narrador = {
  decidir: () => Promise.reject(new Error('O Mestre de IA não está configurado.')),
  desfechar: () => Promise.reject(new Error('O Mestre de IA não está configurado.')),
};

/**
 * Dependências de produção: narrador do provedor configurado + Ruleset e
 * conteúdo do snapshot gravado na campanha (fonte de verdade na retomada).
 */
function criarDependencias(
  config: AIConfig | null,
  save: CampaignSave | null,
): DependenciasTurno {
  return {
    narrador: config ? criarNarradorIA(config) : NARRADOR_INDISPONIVEL,
    ruleset: save ? rulesetDaCampanha(save) : d20Medio,
    bundle: save ? bundleDaCampanha(save) : placeholderWorldBundle,
  };
}

export default function App() {
  const [settings, setSettings] = useState<LoadedAISettings | null>(() => loadAISettings());
  const [prefs, setPrefs] = useState<Preferencias>(() => carregarPreferencias());
  const [initialLoad] = useState(() => carregarSave());
  const [campaign, setCampaign] = useState<CampaignSave | null>(() =>
    initialLoad.status === 'ok' ? initialLoad.save : null,
  );
  const [saveIssue, setSaveIssue] = useState<SaveIssue | null>(() => {
    if (initialLoad.status === 'ok' || initialLoad.status === 'vazio') {
      return null;
    }
    return {
      status: initialLoad.status,
      mensagem: initialLoad.mensagem,
      detalhes: initialLoad.status === 'invalido' ? initialLoad.erros : [],
    };
  });
  const [saveIndicator, setSaveIndicator] = useState<SaveIndicatorState>(() =>
    initialLoad.status === 'ok'
      ? { status: 'saved', salvoEm: initialLoad.save.atualizadaEm }
      : { status: 'idle' },
  );
  const [compactionNotice, setCompactionNotice] = useState<string | null>(null);
  const [campaignDialog, setCampaignDialog] = useState<CampaignDialog>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const pwaUpdate = usePwaUpdate();
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [rollingTurnId, setRollingTurnId] = useState<string | null>(null);
  const [runningStage, setRunningStage] = useState<EtapaEmExecucao | null>(null);
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState<{ seq: number; text: string }>({ seq: 0, text: '' });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const rollingTurnRef = useRef<string | null>(null);
  const runningStageRef = useRef<EtapaEmExecucao | null>(null);
  const flowTokenRef = useRef(0);
  const campaignRef = useRef<CampaignSave | null>(campaign);
  const feedRef = useRef<HTMLDivElement>(null);
  const isCompact = useMediaQuery('(max-width: 1180px)');
  const { canInstall, install } = useInstallPrompt();

  const prepararTeste = useCallback((pedido: CheckRequest) => {
    const save = campaignRef.current;
    if (!save) {
      throw new Error('Não há campanha para preparar o teste.');
    }
    return prepararAdjudicacao(rulesetDaCampanha(save), pedido, save.estado);
  }, []);

  const announce = (text: string) => {
    setLive((previous) => ({ seq: previous.seq + 1, text }));
  };

  const currentTurns = useCallback((): ChronicleTurn[] => campaignRef.current?.transcricao ?? [], []);

  const marcarEtapa = (stage: EtapaEmExecucao | null) => {
    runningStageRef.current = stage;
    setRunningStage(stage);
  };

  /**
   * Só limpa a etapa que ainda é a mesma execução; uma resposta antiga que
   * termina depois de a campanha ser substituída nunca apaga o fluxo novo.
   */
  const limparEtapa = (stage: EtapaEmExecucao) => {
    if (runningStageRef.current !== stage) {
      return;
    }
    marcarEtapa(null);
  };

  /**
   * Ponto único de atualização estável da campanha: grava estado + transcrição
   * juntos (nunca parciais), compacta se necessário e faz o autosave síncrono.
   */
  const commitCampaign = (estado: CampaignState, transcricao: ChronicleTurn[]) => {
    const base = campaignRef.current;
    if (!base) {
      return;
    }
    const agora = new Date().toISOString();
    let atualizada = atualizarCampanha(base, { estado, transcricao }, agora);
    const compactacao = compactarTurnos(atualizada);
    if (compactacao.compactou) {
      atualizada = compactacao.save;
      if (compactacao.aviso) {
        setCompactionNotice(compactacao.aviso);
      }
    }
    campaignRef.current = atualizada;
    setCampaign(atualizada);

    const resultado = gravarSave(atualizada);
    if (resultado.status === 'ok') {
      setSaveIndicator({ status: 'saved', salvoEm: resultado.salvoEm });
    } else {
      setSaveIndicator({ status: 'error', mensagem: resultado.mensagem });
    }
  };

  const openSettings = useCallback(() => {
    setPendingAction(null);
    setMobilePanel(null);
    setSettingsOpen(true);
  }, []);

  const openSettingsForPending = useCallback((pending: PendingAction) => {
    setPendingAction(pending);
    setMobilePanel(null);
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    setPendingAction(null);
  }, []);

  const closeMobilePanel = useCallback(() => setMobilePanel(null), []);
  const openAdventure = useCallback(() => setMobilePanel('adventure'), []);
  const openSheet = useCallback(() => setMobilePanel('sheet'), []);

  const openCampaign = useCallback((view: Exclude<CampaignDialog, null> = 'menu') => {
    setPendingAction(null);
    setSettingsOpen(false);
    setMobilePanel(null);
    setCampaignDialog(view);
  }, []);

  const openCampaignMenu = useCallback(() => openCampaign('menu'), [openCampaign]);
  const closeCampaign = useCallback(() => setCampaignDialog(null), []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isCompact) {
      setMobilePanel(null);
    }
  }, [isCompact]);

  const turnsQtd = campaign?.transcricao.length ?? 0;
  useEffect(() => {
    if (turnsQtd === 0) {
      return;
    }
    const feed = feedRef.current;
    if (!feed || typeof feed.scrollTo !== 'function') {
      return;
    }
    const reduceMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    feed.scrollTo({ top: feed.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [turnsQtd]);

  const emExecucao = () =>
    rollingTurnRef.current !== null || runningStageRef.current !== null;

  const fluxoAtivo = () => emExecucao() || turnoEmAndamento(currentTurns());

  async function narrarDesfecho(
    deps: DependenciasTurno,
    turno: ChronicleTurn,
    estado: CampaignState,
    turnsAnteriores: ChronicleTurn[],
  ) {
    const token = flowTokenRef.current;
    const estagio: EtapaEmExecucao = { turnId: turno.id, etapa: 'desfecho', token };
    marcarEtapa(estagio);
    try {
      const desfecho = await executarEtapaDesfecho(deps, {
        turn: turno,
        estado,
        turnsAnteriores,
      });
      if (flowTokenRef.current !== token) {
        return;
      }
      const transcricao = currentTurns().map((item) =>
        item.id === desfecho.turn.id ? desfecho.turn : item,
      );
      commitCampaign(desfecho.estado, transcricao);

      if (desfecho.turn.phase === 'completa') {
        announce('Desfecho narrado pelo Mestre.');
      }
    } finally {
      limparEtapa(estagio);
    }
  }

  /**
   * Conduz o turno até onde der sem nunca rolar automaticamente:
   * - `pendente-leitura`: etapa 1 (leitura); com teste, pausa em `pendente-rolagem`;
   * - `pendente-desfecho`: etapa 2 (desfecho), usada também no retry que reusa a rolagem.
   * A rolagem só acontece em `handleRoll`, disparada pelo jogador.
   */
  async function executarFluxo(
    config: AIConfig,
    turnoInicial: ChronicleTurn,
    turnsAnteriores: ChronicleTurn[],
    estadoInicial: CampaignState,
  ) {
    const token = flowTokenRef.current;
    const deps = criarDependencias(config, campaignRef.current);
    let turno = turnoInicial;
    let estado = estadoInicial;

    if (turno.phase === 'pendente-leitura') {
      const estagio: EtapaEmExecucao = { turnId: turno.id, etapa: 'leitura', token };
      marcarEtapa(estagio);
      try {
        const leitura = await executarEtapaLeitura(deps, {
          turn: turno,
          estado,
          turnsAnteriores,
        });
        if (flowTokenRef.current !== token) {
          return;
        }
        turno = leitura.turn;
        estado = leitura.estado;
        const transcricao = currentTurns().map((item) =>
          item.id === turno.id ? turno : item,
        );
        commitCampaign(estado, transcricao);

        if (turno.phase === 'erro') {
          return;
        }

        if (turno.phase === 'pendente-rolagem') {
          if (turno.decision?.teste_proposto) {
            const preparo = prepararAdjudicacao(deps.ruleset, turno.decision.teste_proposto, estado);
            announce(
              `Teste proposto de ${preparo.periciaLabel}, CD ${preparo.cd}. Role o D20 para continuar.`,
            );
          }
          return;
        }

        announce('Resposta do Mestre recebida.');
        if (turno.phase !== 'pendente-desfecho') {
          return;
        }
      } finally {
        limparEtapa(estagio);
      }
    }

    if (flowTokenRef.current !== token) {
      return;
    }
    await narrarDesfecho(deps, turno, estado, turnsAnteriores);
  }

  /**
   * Rolagem interativa: chamada uma única vez pelo botão "Rolar D20".
   * Síncrona e local (sem rede); guarda contra clique duplo e rerrolagem.
   */
  function handleRoll(turnId: string) {
    if (rollingTurnRef.current !== null) {
      return;
    }
    const current = currentTurns();
    const target = current.find((turn) => turn.id === turnId);
    if (!target || target.phase !== 'pendente-rolagem' || target.resolution) {
      return;
    }
    const save = campaignRef.current;
    if (!save) {
      return;
    }
    const turnsAnteriores = current.filter((turn) => turn.id !== turnId);
    const deps = criarDependencias(settings?.config ?? null, save);
    rollingTurnRef.current = turnId;
    try {
      const rolado = resolverRolagem(deps, { turn: target, estado: save.estado, turnsAnteriores });
      const transcricao = current.map((item) => (item.id === turnId ? rolado.turn : item));
      commitCampaign(rolado.estado, transcricao);
      setRollingTurnId(turnId);
    } catch {
      rollingTurnRef.current = null;
      announce('Não foi possível resolver a rolagem. Tente novamente.');
    }
  }

  /**
   * Fim da revelação (4 estágios, "Pular animação" ou reduced motion): idempotente.
   * Anuncia o resultado uma única vez e, no modo normal, inicia o desfecho.
   */
  function handleRevealEnd(turnId: string) {
    if (rollingTurnRef.current !== turnId) {
      return;
    }
    rollingTurnRef.current = null;
    setRollingTurnId(null);

    const target = currentTurns().find((turn) => turn.id === turnId);
    if (!target) {
      return;
    }
    if (target.resolution) {
      const resolucao = target.resolution;
      announce(
        `Teste de ${resolucao.periciaLabel} resolvido: total ${resolucao.total}, ${
          resolucao.sucesso ? 'sucesso' : 'falha'
        }.`,
      );
    }
    if (target.phase !== 'pendente-desfecho') {
      return;
    }
    const save = campaignRef.current;
    if (!save) {
      return;
    }
    if (!settings) {
      announce('Teste resolvido. Configure sua chave para o Mestre narrar o desfecho.');
      return;
    }
    const turnsAnteriores = currentTurns().filter((turn) => turn.id !== turnId);
    const deps = criarDependencias(settings.config, save);
    void narrarDesfecho(deps, target, save.estado, turnsAnteriores);
  }

  async function dispatchTurn(pending: PendingAction, config: AIConfig) {
    const action = pending.action.trim();
    if (action.length < 2) {
      return;
    }
    const save = campaignRef.current;
    if (!save) {
      return;
    }

    const turnsAnteriores = [...currentTurns()];
    const newTurn = criarTurno({
      id: createTurnId(),
      action,
      tag: pending.tag,
      createdAt: new Date().toISOString(),
      mode: modoDePreferencia(prefs.modoEconomico),
    });

    commitCampaign(save.estado, [...turnsAnteriores, newTurn]);
    await executarFluxo(config, newTurn, turnsAnteriores, save.estado);
  }

  function handleRetry(turnId: string) {
    if (!settings) {
      return;
    }
    const current = currentTurns();
    if (fluxoAtivo()) {
      return;
    }
    const target = current.find((turn) => turn.id === turnId);
    if (!target || target.phase !== 'erro') {
      return;
    }
    // Retry só no turno mais recente: turnos antigos ficam como registro do que houve.
    if (current[current.length - 1]?.id !== turnId) {
      return;
    }
    const save = campaignRef.current;
    if (!save) {
      return;
    }

    const turnsAnteriores = current.filter((turn) => turn.id !== turnId);
    const retomado: ChronicleTurn =
      target.error?.etapa === 'desfecho' && target.decision && target.resolution && target.meta
        ? { ...target, phase: 'pendente-desfecho', outcome: undefined, error: undefined }
        : {
            ...target,
            phase: 'pendente-leitura',
            decision: undefined,
            resolution: undefined,
            outcome: undefined,
            error: undefined,
            meta: undefined,
          };

    commitCampaign(
      save.estado,
      current.map((item) => (item.id === turnId ? retomado : item)),
    );
    void executarFluxo(settings.config, retomado, turnsAnteriores, save.estado);
  }

  /** Retomada manual de turno pendente de leitura (ex.: após recarregar a aba). */
  function handleContinueReading(turnId: string) {
    if (emExecucao()) {
      return;
    }
    const current = currentTurns();
    const target = current.find((turn) => turn.id === turnId);
    if (!target || target.phase !== 'pendente-leitura' || target.decision) {
      return;
    }
    if (current[current.length - 1]?.id !== turnId) {
      return;
    }
    const save = campaignRef.current;
    if (!save) {
      return;
    }
    if (!settings) {
      openSettings();
      return;
    }
    const turnsAnteriores = current.filter((turn) => turn.id !== turnId);
    void executarFluxo(settings.config, target, turnsAnteriores, save.estado);
  }

  /** Retomada manual de turno pendente de desfecho: reusa a ResolucaoTeste sem rerolar. */
  function handleContinueOutcome(turnId: string) {
    if (emExecucao()) {
      return;
    }
    const current = currentTurns();
    const target = current.find((turn) => turn.id === turnId);
    if (!target || target.phase !== 'pendente-desfecho') {
      return;
    }
    if (current[current.length - 1]?.id !== turnId) {
      return;
    }
    const save = campaignRef.current;
    if (!save) {
      return;
    }
    if (!settings) {
      openSettings();
      return;
    }
    const turnsAnteriores = current.filter((turn) => turn.id !== turnId);
    const deps = criarDependencias(settings.config, save);
    void narrarDesfecho(deps, target, save.estado, turnsAnteriores);
  }

  function handleSubmitDraft() {
    const action = draft.trim();
    if (action.length < 2 || fluxoAtivo()) {
      return;
    }

    const pending: PendingAction = { action, tag: null };
    if (!settings) {
      openSettingsForPending(pending);
      return;
    }

    setDraft('');
    void dispatchTurn(pending, settings.config);
  }

  function handleSuggestion(suggestion: DmSuggestion) {
    if (fluxoAtivo()) {
      return;
    }

    const pending: PendingAction = { action: suggestion.acao, tag: suggestion.rotulo };
    if (!settings) {
      openSettingsForPending(pending);
      return;
    }

    if (draft.trim() === pending.action) {
      setDraft('');
    }
    void dispatchTurn(pending, settings.config);
  }

  function handleSaveSettings(config: AIConfig, remember: boolean) {
    const stored = saveAISettings(config, remember);
    setSettings(stored);
    const pending = pendingAction;
    setSettingsOpen(false);
    setPendingAction(null);

    if (pending) {
      setDraft((current) => (current.trim() === pending.action ? '' : current));
      void dispatchTurn(pending, stored.config);
    }
  }

  function handleRemoveKey() {
    clearAISettings();
    setSettings(null);
    setSettingsOpen(false);
    setPendingAction(null);
  }

  function handleModoEconomicoChange(modoEconomico: boolean) {
    const next: Preferencias = { ...prefs, modoEconomico };
    setPrefs(next);
    salvarPreferencias(next);
  }

  function handleInstall() {
    void install();
  }

  function resetChronicle() {
    flowTokenRef.current += 1;
    rollingTurnRef.current = null;
    setRollingTurnId(null);
    marcarEtapa(null);
    setDraft('');
    setPendingAction(null);
    setMobilePanel(null);
  }

  function persistirSaveIndicador(resultado: ReturnType<typeof gravarSave>) {
    if (resultado.status === 'ok') {
      setSaveIndicator({ status: 'saved', salvoEm: resultado.salvoEm });
    } else {
      setSaveIndicator({ status: 'error', mensagem: resultado.mensagem });
    }
  }

  function handleCreateCharacter(ficha: CharacterSheet) {
    const agora = new Date().toISOString();
    const nova = criarNovaCampanha({
      id: createCampaignId(),
      agora,
      ficha,
      bundle: placeholderWorldBundle,
    });
    resetChronicle();
    setCompactionNotice(null);
    setSaveIssue(null);
    campaignRef.current = nova;
    setCampaign(nova);
    persistirSaveIndicador(gravarSave(nova));
    announce(`Personagem ${ficha.nome} criado. A abertura da aventura está pronta.`);
  }

  function handleExportCampaign(): boolean {
    const save = campaignRef.current;
    if (!save) {
      return false;
    }
    try {
      baixarArquivoJson(nomeArquivoExportacao(save), exportarSave(save));
      return true;
    } catch {
      return false;
    }
  }

  function handleImportCampaign(save: CampaignSave) {
    resetChronicle();
    setCompactionNotice(null);
    setSaveIssue(null);
    setCampaignDialog(null);
    campaignRef.current = save;
    setCampaign(save);
    persistirSaveIndicador(gravarSave(save));
    announce(`Campanha de ${save.estado.personagem.nome} importada.`);
  }

  function handleConfirmNewCampaign() {
    limparSave();
    campaignRef.current = null;
    setCampaign(null);
    setCompactionNotice(null);
    setSaveIssue(null);
    setSaveIndicator({ status: 'idle' });
    setCampaignDialog(null);
    resetChronicle();
    announce('Criação de novo personagem aberta.');
  }

  function handleStartFreshFromIssue() {
    limparSave();
    setSaveIssue(null);
    announce('Criação de novo personagem aberta.');
  }

  function handleDismissSaveIssue() {
    setSaveIssue(null);
  }

  const turns = campaign?.transcricao ?? [];
  const character = campaign?.estado.personagem ?? null;
  const campanhaBundle = useMemo(
    () => (campaign ? bundleDaCampanha(campaign) : null),
    [campaign],
  );
  const localAtualId =
    campaign?.estado.localAtualId ?? campanhaBundle?.mundo.locais[0]?.id ?? '';
  const lexicoDestaque = useMemo(
    () =>
      criarLexicoDestaque({
        bundle: campanhaBundle ?? placeholderWorldBundle,
        personagem: campaign?.estado.personagem ?? null,
      }),
    [campanhaBundle, campaign?.estado.personagem],
  );
  const pendingTurn = turns.find(
    (turn) =>
      turn.phase === 'pendente-leitura' ||
      turn.phase === 'pendente-rolagem' ||
      turn.phase === 'pendente-desfecho',
  );
  const emEtapa = rollingTurnId !== null || runningStage !== null;
  const updateBlocked = emEtapa || pendingAction !== null;
  let loadingStage: EtapaCarregamento | null = null;
  if (rollingTurnId !== null) {
    loadingStage = 'revelando-rolagem';
  } else if (runningStage?.etapa === 'leitura') {
    loadingStage = 'leitura';
  } else if (runningStage?.etapa === 'desfecho') {
    loadingStage = 'desfecho';
  } else if (pendingTurn?.phase === 'pendente-rolagem') {
    loadingStage = 'aguardando-rolagem';
  } else if (pendingTurn?.phase === 'pendente-desfecho') {
    loadingStage = 'aguardando-desfecho';
  } else if (pendingTurn?.phase === 'pendente-leitura') {
    loadingStage = 'aguardando-leitura';
  }
  const latestTurn = turns[turns.length - 1] ?? null;
  const latestSuggestionTurn = [...turns]
    .reverse()
    .find((turn) => turn.decision !== undefined || turn.outcome !== undefined);
  const aventuraAtual = campanhaBundle?.aventuras[0] ?? null;
  const suggestions: DmSuggestion[] =
    latestSuggestionTurn?.outcome?.sugestoes ??
    latestSuggestionTurn?.decision?.sugestoes ??
    aventuraAtual?.sugestoesIniciais ??
    [];
  const suggestionsSource: 'initial' | 'master' = latestSuggestionTurn ? 'master' : 'initial';
  const jsonValidated = turns.some((turn) => turn.decision !== undefined);
  const hasResolvedTest = turns.some((turn) => turn.resolution !== undefined);

  return (
    <div className="app-shell">
      <a className="skip-link" href={character ? '#action-input' : '#character-name'}>
        {character ? 'Ir para a caixa de ação' : 'Ir para a criação de personagem'}
      </a>

      <TopBar
        settings={settings}
        mobilePanel={mobilePanel}
        onOpenAdventure={openAdventure}
        onOpenSheet={openSheet}
        onOpenSettings={openSettings}
        onOpenCampaign={openCampaignMenu}
        canInstall={canInstall}
        onInstall={handleInstall}
        showPanels={character !== null}
        saveIndicator={saveIndicator}
      />

      {pwaUpdate.needRefresh && (
        <UpdateBanner
          blocked={updateBlocked}
          onUpdate={pwaUpdate.updateNow}
          onDismiss={pwaUpdate.dismiss}
        />
      )}

      {!isOnline && (
        <div className="offline-banner" role="status">
          <IconWifiOff aria-hidden="true" />
          <span>
            {character
              ? 'Você está offline. A crônica continua legível, mas o Mestre precisa de conexão para responder.'
              : 'Você está offline. A criação continua disponível com sugestões locais; a assistência de IA precisa de conexão.'}
          </span>
        </div>
      )}

      {saveIndicator.status === 'error' && (
        <div className="save-error-banner" role="alert">
          <IconAlert aria-hidden="true" />
          <span>{saveIndicator.mensagem}</span>
        </div>
      )}

      {saveIssue && (
        <section className="save-issue" aria-labelledby="save-issue-title">
          <span className="save-issue-icon" aria-hidden="true">
            <IconAlert />
          </span>
          <div className="save-issue-copy">
            <div role="alert">
              <p className="save-issue-title" id="save-issue-title">
                A campanha salva não pôde ser aberta.
              </p>
              <p className="save-issue-text">{saveIssue.mensagem}</p>
            </div>
            {saveIssue.detalhes.length > 0 && (
              <details className="save-issue-details">
                <summary>Detalhes técnicos</summary>
                <ul>
                  {saveIssue.detalhes.map((detalhe, index) => (
                    <li key={index}>{detalhe}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className="save-issue-actions">
              {saveIssue.status === 'indisponivel' ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleDismissSaveIssue}
                >
                  Continuar sem salvar
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={openCampaignMenu}
                  >
                    Importar backup
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleStartFreshFromIssue}
                  >
                    Iniciar nova campanha
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {campaign && character && campanhaBundle && aventuraAtual ? (
        <div className="workspace">
          <AdventureRail
            isCompact={isCompact}
            isOpen={mobilePanel === 'adventure'}
            onClose={closeMobilePanel}
            bundle={campanhaBundle}
            localAtualId={localAtualId}
            hasKey={Boolean(settings)}
            jsonValidated={jsonValidated}
            hasResolvedTest={hasResolvedTest}
            campaignSaved={saveIndicator.status === 'saved'}
          />

          <main className="chronicle" id="mesa" aria-label="Mesa de prova">
            <Chronicle
              turns={turns}
              hasConfig={Boolean(settings)}
              busy={emEtapa}
              latestTurnId={latestTurn?.id ?? null}
              onOpenSettings={openSettings}
              onRetry={handleRetry}
              onRoll={handleRoll}
              onRevealEnd={handleRevealEnd}
              onContinueReading={handleContinueReading}
              onContinueOutcome={handleContinueOutcome}
              prepararTeste={prepararTeste}
              rollingTurnId={rollingTurnId}
              lexicoDestaque={lexicoDestaque}
              bundle={campanhaBundle}
              localAtualId={localAtualId}
              resumo={campaign.resumo}
              avisoCompactacao={compactionNotice}
              feedRef={feedRef}
            />
            <ComposerDock
              suggestions={suggestions}
              suggestionsSource={suggestionsSource}
              loadingStage={loadingStage}
              draft={draft}
              hasKey={Boolean(settings)}
              modoEconomico={prefs.modoEconomico}
              onDraftChange={setDraft}
              onSubmit={handleSubmitDraft}
              onSuggestion={handleSuggestion}
            />
          </main>

          <SheetPanel
            isCompact={isCompact}
            isOpen={mobilePanel === 'sheet'}
            onClose={closeMobilePanel}
            character={character}
            relations={campaign.estado.relacoes}
            world={campanhaBundle.mundo}
            onNewCharacter={() => openCampaign('confirm-new')}
          />

          {mobilePanel && (
            <div className="drawer-scrim" aria-hidden="true" onMouseDown={closeMobilePanel} />
          )}
        </div>
      ) : (
        <CharacterCreation
          onComplete={handleCreateCharacter}
          aiConfig={settings?.config ?? null}
          isOnline={isOnline}
          onOpenSettings={openSettings}
        />
      )}

      {settingsOpen && (
        <SettingsPanel
          current={settings}
          hasPendingAction={pendingAction !== null}
          modoEconomico={prefs.modoEconomico}
          onModoEconomicoChange={handleModoEconomicoChange}
          onClose={closeSettings}
          onSave={handleSaveSettings}
          onRemove={handleRemoveKey}
        />
      )}

      {campaignDialog && (
        <CampaignPanel
          save={campaign}
          saveIndicator={saveIndicator}
          startView={campaignDialog}
          onClose={closeCampaign}
          onExport={handleExportCampaign}
          onImport={handleImportCampaign}
          onNewCampaign={handleConfirmNewCampaign}
        />
      )}

      <p className="sr-only" role="status" aria-live="polite">
        <span key={live.seq}>{live.text}</span>
      </p>
    </div>
  );
}
