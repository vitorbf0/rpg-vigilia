import { useCallback, useEffect, useRef, useState } from 'react';
import { requestDmTurn } from './ai/client';
import { toAIRequestError } from './ai/errors';
import { clearAISettings, loadAISettings, saveAISettings, type LoadedAISettings } from './ai/keyStore';
import type { DmSuggestion } from './ai/schema';
import type { AIConfig, HistoryTurn } from './ai/types';
import type { ChronicleTurn, PendingAction, TurnErrorInfo } from './app/types';
import { AdventureRail } from './components/AdventureRail';
import { CharacterCreation } from './components/CharacterCreation';
import { Chronicle } from './components/Chronicle';
import { ComposerDock } from './components/ComposerDock';
import { IconWifiOff } from './components/Icons';
import { SettingsPanel } from './components/SettingsPanel';
import { SheetPanel } from './components/SheetPanel';
import { TopBar } from './components/TopBar';
import { placeholderAdventure, placeholderWorld } from './content/placeholderWorld';
import { criarEstadoInicial } from './game/campaign';
import type { CharacterSheet } from './game/character';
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

function toTurnErrorInfo(error: unknown): TurnErrorInfo {
  const normalized = toAIRequestError(error);
  return {
    code: normalized.code,
    message: normalized.userMessage,
    hint: normalized.hint,
    detail: normalized.detail,
  };
}

function historyFrom(turns: ChronicleTurn[]): HistoryTurn[] {
  return turns.flatMap((turn) => {
    if (turn.status !== 'complete' || !turn.response) {
      return [];
    }
    return [
      { autor: 'jogador' as const, texto: turn.action },
      { autor: 'mestre' as const, texto: turn.response.narracao },
    ];
  });
}

export default function App() {
  const [settings, setSettings] = useState<LoadedAISettings | null>(() => loadAISettings());
  const [campaign, setCampaign] = useState<CampaignState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [turns, setTurns] = useState<ChronicleTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [liveMessage, setLiveMessage] = useState('');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const turnsRef = useRef<ChronicleTurn[]>([]);
  const feedRef = useRef<HTMLDivElement>(null);
  const isCompact = useMediaQuery('(max-width: 1180px)');
  const { canInstall, install } = useInstallPrompt();

  const updateTurns = (updater: (current: ChronicleTurn[]) => ChronicleTurn[]) => {
    const next = updater(turnsRef.current);
    turnsRef.current = next;
    setTurns(next);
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

  async function runTurnRequest(turnId: string, action: string, history: HistoryTurn[], config: AIConfig) {
    try {
      const result = await requestDmTurn(config, { action, history });
      const patch: Partial<ChronicleTurn> = {
        status: 'complete',
        response: result.data,
        meta: result.meta,
        error: undefined,
      };
      updateTurns((current) => current.map((turn) => (turn.id === turnId ? { ...turn, ...patch } : turn)));
      setLiveMessage(`Resposta do Mestre recebida e validada. ${result.data.narracao.slice(0, 160)}`);
    } catch (error) {
      const info = toTurnErrorInfo(error);
      const patch: Partial<ChronicleTurn> = {
        status: 'error',
        error: info,
        response: undefined,
        meta: undefined,
      };
      updateTurns((current) => current.map((turn) => (turn.id === turnId ? { ...turn, ...patch } : turn)));
    }
  }

  async function dispatchTurn(pending: PendingAction, config: AIConfig) {
    const action = pending.action.trim();
    if (action.length < 2) {
      return;
    }

    const history = historyFrom(turnsRef.current);
    const turnId = createTurnId();
    const newTurn: ChronicleTurn = {
      id: turnId,
      action,
      tag: pending.tag,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    updateTurns((current) => [...current, newTurn]);
    await runTurnRequest(turnId, action, history, config);
  }

  function handleRetry(turnId: string) {
    if (!settings) {
      return;
    }
    if (turnsRef.current.some((turn) => turn.status === 'pending')) {
      return;
    }
    const target = turnsRef.current.find((turn) => turn.id === turnId);
    if (!target) {
      return;
    }

    const history = historyFrom(turnsRef.current.filter((turn) => turn.id !== turnId));
    const patch: Partial<ChronicleTurn> = {
      status: 'pending',
      response: undefined,
      meta: undefined,
      error: undefined,
    };
    updateTurns((current) => current.map((turn) => (turn.id === turnId ? { ...turn, ...patch } : turn)));
    void runTurnRequest(turnId, target.action, history, settings.config);
  }

  function handleSubmitDraft() {
    const action = draft.trim();
    if (action.length < 2 || turnsRef.current.some((turn) => turn.status === 'pending')) {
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
    if (turnsRef.current.some((turn) => turn.status === 'pending')) {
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

  function handleInstall() {
    void install();
  }

  function resetChronicle() {
    turnsRef.current = [];
    setTurns([]);
    setDraft('');
    setPendingAction(null);
    setMobilePanel(null);
  }

  function handleCreateCharacter(ficha: CharacterSheet) {
    setCampaign(criarEstadoInicial(ficha, placeholderWorld, placeholderAdventure));
    resetChronicle();
    setLiveMessage(`Personagem ${ficha.nome} criado. A abertura da aventura está pronta.`);
  }

  function handleNewCharacter() {
    setCampaign(null);
    resetChronicle();
    setLiveMessage('Criação de novo personagem aberta.');
  }

  const character = campaign?.personagem ?? null;
  const isLoading = turns.some((turn) => turn.status === 'pending');
  const completedTurns = turns.filter((turn) => turn.status === 'complete' && turn.response);
  const latestCompleted = completedTurns[completedTurns.length - 1] ?? null;
  const suggestions: DmSuggestion[] = latestCompleted?.response
    ? latestCompleted.response.sugestoes
    : placeholderAdventure.sugestoesIniciais;
  const suggestionsSource: 'initial' | 'master' = latestCompleted?.response ? 'master' : 'initial';
  const jsonValidated = completedTurns.length > 0;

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
          <span>Você está offline. A crônica continua legível, mas o Mestre precisa de conexão para responder.</span>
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
          />

          <main className="chronicle" id="mesa" aria-label="Mesa de prova">
            <Chronicle
              turns={turns}
              hasConfig={Boolean(settings)}
              busy={isLoading}
              onOpenSettings={openSettings}
              onRetry={handleRetry}
              feedRef={feedRef}
            />
            <ComposerDock
              suggestions={suggestions}
              suggestionsSource={suggestionsSource}
              isLoading={isLoading}
              draft={draft}
              hasKey={Boolean(settings)}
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
        <CharacterCreation onComplete={handleCreateCharacter} />
      )}

      {settingsOpen && (
        <SettingsPanel
          current={settings}
          hasPendingAction={pendingAction !== null}
          onClose={closeSettings}
          onSave={handleSaveSettings}
          onRemove={handleRemoveKey}
        />
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {liveMessage}
      </p>
    </div>
  );
}
