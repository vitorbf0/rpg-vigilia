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
} from './app/turn';
import type { ChronicleTurn, PendingAction } from './app/types';
import { AdventureRail } from './components/AdventureRail';
import { CharacterCreation } from './components/CharacterCreation';
import { Chronicle } from './components/Chronicle';
import { ComposerDock, type EtapaCarregamento } from './components/ComposerDock';
import { IconWifiOff } from './components/Icons';
import { SettingsPanel } from './components/SettingsPanel';
import { SheetPanel } from './components/SheetPanel';
import { TopBar } from './components/TopBar';
import { placeholderAdventure, placeholderWorld, placeholderWorldBundle } from './content/placeholderWorld';
import { prepararAdjudicacao } from './game/adjudicacao';
import { criarEstadoInicial } from './game/campaign';
import type { CharacterSheet } from './game/character';
import { criarLexicoDestaque } from './game/destaqueNarrativo';
import { d20Medio } from './game/rules/d20Medio';
import type { CheckRequest } from './game/rules/types';
import type { CampaignState } from './game/schema';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { useMediaQuery } from './hooks/useMediaQuery';

type MobilePanel = 'adventure' | 'sheet' | null;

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

function turnoEmAndamento(turns: readonly ChronicleTurn[]): boolean {
  return turns.some(
    (turn) =>
      turn.phase === 'pendente-leitura' ||
      turn.phase === 'pendente-rolagem' ||
      turn.phase === 'pendente-desfecho',
  );
}

/** Dependências de produção: narrador do provedor configurado + Ruleset real. */
function criarDependencias(config: AIConfig): DependenciasTurno {
  return {
    narrador: criarNarradorIA(config),
    ruleset: d20Medio,
    bundle: placeholderWorldBundle,
  };
}

export default function App() {
  const [settings, setSettings] = useState<LoadedAISettings | null>(() => loadAISettings());
  const [prefs, setPrefs] = useState<Preferencias>(() => carregarPreferencias());
  const [campaign, setCampaign] = useState<CampaignState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [turns, setTurns] = useState<ChronicleTurn[]>([]);
  const [rollingTurnId, setRollingTurnId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState<{ seq: number; text: string }>({ seq: 0, text: '' });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const turnsRef = useRef<ChronicleTurn[]>([]);
  const rollingTurnRef = useRef<string | null>(null);
  const campaignRef = useRef<CampaignState | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const isCompact = useMediaQuery('(max-width: 1180px)');
  const { canInstall, install } = useInstallPrompt();

  const prepararTeste = useCallback((pedido: CheckRequest) => {
    const estado = campaignRef.current;
    if (!estado) {
      throw new Error('Não há campanha para preparar o teste.');
    }
    return prepararAdjudicacao(d20Medio, pedido, estado);
  }, []);

  const updateTurns = (updater: (current: ChronicleTurn[]) => ChronicleTurn[]) => {
    const next = updater(turnsRef.current);
    turnsRef.current = next;
    setTurns(next);
  };

  const applyCampaign = (next: CampaignState | null) => {
    campaignRef.current = next;
    setCampaign(next);
  };

  const announce = (text: string) => {
    setLive((previous) => ({ seq: previous.seq + 1, text }));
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

  useEffect(() => {
    if (turns.length === 0) {
      return;
    }
    const feed = feedRef.current;
    if (!feed || typeof feed.scrollTo !== 'function') {
      return;
    }
    const reduceMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    feed.scrollTo({ top: feed.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [turns]);

  const fluxoAtivo = () =>
    rollingTurnRef.current !== null || turnoEmAndamento(turnsRef.current);

  async function narrarDesfecho(
    deps: DependenciasTurno,
    turno: ChronicleTurn,
    estado: CampaignState,
    turnsAnteriores: ChronicleTurn[],
  ) {
    const desfecho = await executarEtapaDesfecho(deps, {
      turn: turno,
      estado,
      turnsAnteriores,
    });
    updateTurns((current) => current.map((item) => (item.id === desfecho.turn.id ? desfecho.turn : item)));
    applyCampaign(desfecho.estado);

    if (desfecho.turn.phase === 'completa') {
      announce('Desfecho narrado pelo Mestre.');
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
    const deps = criarDependencias(config);
    let turno = turnoInicial;
    let estado = estadoInicial;

    if (turno.phase === 'pendente-leitura') {
      const leitura = await executarEtapaLeitura(deps, {
        turn: turno,
        estado,
        turnsAnteriores,
      });
      turno = leitura.turn;
      estado = leitura.estado;
      updateTurns((current) => current.map((item) => (item.id === turno.id ? turno : item)));
      applyCampaign(estado);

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
    }

    await narrarDesfecho(deps, turno, estado, turnsAnteriores);
  }

  /**
   * Rolagem interativa: chamada uma única vez pelo botão "Rolar D20".
   * Síncrona e local (sem rede); guarda contra clique duplo e rerrolagem.
   */
  function handleRoll(turnId: string) {
    if (!settings || rollingTurnRef.current !== null) {
      return;
    }
    const current = turnsRef.current;
    const target = current.find((turn) => turn.id === turnId);
    if (!target || target.phase !== 'pendente-rolagem' || target.resolution) {
      return;
    }
    const estado = campaignRef.current;
    if (!estado) {
      return;
    }
    const turnsAnteriores = current.filter((turn) => turn.id !== turnId);
    const deps = criarDependencias(settings.config);
    rollingTurnRef.current = turnId;
    try {
      const rolado = resolverRolagem(deps, { turn: target, estado, turnsAnteriores });
      updateTurns((items) => items.map((item) => (item.id === turnId ? rolado.turn : item)));
      applyCampaign(rolado.estado);
      setRollingTurnId(turnId);
    } catch {
      rollingTurnRef.current = null;
      announce('Não foi possível resolver a rolagem. Tente novamente.');
    }
  }

  /**
   * Fim da revelação (3 estágios, "Pular animação" ou reduced motion): idempotente.
   * Anuncia o resultado uma única vez e, no modo normal, inicia o desfecho.
   */
  function handleRevealEnd(turnId: string) {
    if (rollingTurnRef.current !== turnId) {
      return;
    }
    rollingTurnRef.current = null;
    setRollingTurnId(null);

    const target = turnsRef.current.find((turn) => turn.id === turnId);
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
    if (target.phase !== 'pendente-desfecho' || !settings) {
      return;
    }
    const estado = campaignRef.current;
    if (!estado) {
      return;
    }
    const turnsAnteriores = turnsRef.current.filter((turn) => turn.id !== turnId);
    const deps = criarDependencias(settings.config);
    void narrarDesfecho(deps, target, estado, turnsAnteriores);
  }

  async function dispatchTurn(pending: PendingAction, config: AIConfig) {
    const action = pending.action.trim();
    if (action.length < 2) {
      return;
    }
    const estado = campaignRef.current;
    if (!estado) {
      return;
    }

    const turnsAnteriores = [...turnsRef.current];
    const newTurn = criarTurno({
      id: createTurnId(),
      action,
      tag: pending.tag,
      createdAt: new Date().toISOString(),
      mode: modoDePreferencia(prefs.modoEconomico),
    });

    updateTurns((current) => [...current, newTurn]);
    await executarFluxo(config, newTurn, turnsAnteriores, estado);
  }

  function handleRetry(turnId: string) {
    if (!settings) {
      return;
    }
    const current = turnsRef.current;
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
    const estado = campaignRef.current;
    if (!estado) {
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

    updateTurns((items) => items.map((item) => (item.id === turnId ? retomado : item)));
    void executarFluxo(settings.config, retomado, turnsAnteriores, estado);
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
    turnsRef.current = [];
    rollingTurnRef.current = null;
    setRollingTurnId(null);
    setTurns([]);
    setDraft('');
    setPendingAction(null);
    setMobilePanel(null);
  }

  function handleCreateCharacter(ficha: CharacterSheet) {
    applyCampaign(criarEstadoInicial(ficha, placeholderWorld, placeholderAdventure));
    resetChronicle();
    announce(`Personagem ${ficha.nome} criado. A abertura da aventura está pronta.`);
  }

  function handleNewCharacter() {
    applyCampaign(null);
    resetChronicle();
    announce('Criação de novo personagem aberta.');
  }

  const character = campaign?.personagem ?? null;
  const lexicoDestaque = useMemo(
    () =>
      criarLexicoDestaque({
        bundle: placeholderWorldBundle,
        personagem: campaign?.personagem ?? null,
      }),
    [campaign?.personagem],
  );
  const pendingTurn = turns.find(
    (turn) =>
      turn.phase === 'pendente-leitura' ||
      turn.phase === 'pendente-rolagem' ||
      turn.phase === 'pendente-desfecho',
  );
  let loadingStage: EtapaCarregamento | null = null;
  if (rollingTurnId !== null) {
    loadingStage = 'revelando-rolagem';
  } else if (pendingTurn) {
    loadingStage =
      pendingTurn.phase === 'pendente-rolagem'
        ? 'aguardando-rolagem'
        : pendingTurn.phase === 'pendente-desfecho'
          ? 'desfecho'
          : 'leitura';
  }
  const isLoading = loadingStage !== null;
  const latestTurn = turns[turns.length - 1] ?? null;
  const latestSuggestionTurn = [...turns]
    .reverse()
    .find((turn) => turn.decision !== undefined || turn.outcome !== undefined);
  const suggestions: DmSuggestion[] =
    latestSuggestionTurn?.outcome?.sugestoes ??
    latestSuggestionTurn?.decision?.sugestoes ??
    placeholderAdventure.sugestoesIniciais;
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
        canInstall={canInstall}
        onInstall={handleInstall}
        showPanels={character !== null}
      />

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

      {campaign && character ? (
        <div className="workspace">
          <AdventureRail
            isCompact={isCompact}
            isOpen={mobilePanel === 'adventure'}
            onClose={closeMobilePanel}
            hasKey={Boolean(settings)}
            jsonValidated={jsonValidated}
            hasResolvedTest={hasResolvedTest}
          />

          <main className="chronicle" id="mesa" aria-label="Mesa de prova">
            <Chronicle
              turns={turns}
              hasConfig={Boolean(settings)}
              busy={isLoading}
              latestTurnId={latestTurn?.id ?? null}
              onOpenSettings={openSettings}
              onRetry={handleRetry}
              onRoll={handleRoll}
              onRevealEnd={handleRevealEnd}
              prepararTeste={prepararTeste}
              rollingTurnId={rollingTurnId}
              lexicoDestaque={lexicoDestaque}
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
            relations={campaign.relacoes}
            onNewCharacter={handleNewCharacter}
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

      <p className="sr-only" role="status" aria-live="polite">
        <span key={live.seq}>{live.text}</span>
      </p>
    </div>
  );
}
