import { getProviderInfo } from '../ai/providers/catalog';
import type { LoadedAISettings } from '../ai/keyStore';
import { BrandMark } from './BrandMark';
import { IconArchive, IconBook, IconInstall, IconSliders, IconSparkles, IconUser } from './Icons';

export type SaveIndicatorState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved'; salvoEm: string }
  | { status: 'error'; mensagem: string };

interface TopBarProps {
  settings: LoadedAISettings | null;
  mobilePanel: 'adventure' | 'sheet' | null;
  onOpenAdventure: () => void;
  onOpenSheet: () => void;
  onOpenSettings: () => void;
  onOpenCampaign: () => void;
  canInstall: boolean;
  onInstall: () => void;
  showPanels: boolean;
  saveIndicator?: SaveIndicatorState;
}

export function formatarHoraSave(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) {
    return '--:--';
  }
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function saveIndicatorLabel(indicator: SaveIndicatorState): string | null {
  switch (indicator.status) {
    case 'idle':
      return null;
    case 'saving':
      return 'Salvando…';
    case 'saved':
      return `Salvo às ${formatarHoraSave(indicator.salvoEm)}`;
    case 'error':
      return 'Não foi possível salvar';
  }
}

export function TopBar({
  settings,
  mobilePanel,
  onOpenAdventure,
  onOpenSheet,
  onOpenSettings,
  onOpenCampaign,
  canInstall,
  onInstall,
  showPanels,
  saveIndicator = { status: 'idle' },
}: TopBarProps) {
  const provider = settings ? getProviderInfo(settings.config.provider) : null;
  const saveLabel = saveIndicatorLabel(saveIndicator);

  return (
    <header className="topbar">
      <div className="topbar-left">
        {showPanels && (
          <button
            type="button"
            className="icon-button compact-only"
            aria-label="Abrir painel da aventura"
            aria-controls="adventure-rail"
            aria-expanded={mobilePanel === 'adventure'}
            onClick={onOpenAdventure}
          >
            <IconBook />
          </button>
        )}

        <div className="brand" aria-label="Vigília — RPG narrativo solo">
          <BrandMark size={40} className="brand-mark" />
          <span className="brand-name">Vigília</span>
          <span className="brand-tagline">RPG narrativo solo</span>
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="topbar-campaign"
          onClick={onOpenCampaign}
          aria-haspopup="dialog"
          aria-label="Campanha"
          title="Campanha, exportar e importar backups"
        >
          <IconArchive aria-hidden="true" />
          <span className="topbar-campaign-label">Campanha</span>
        </button>

        {showPanels && saveLabel && (
          <div
            className={`save-status is-${saveIndicator.status}`}
            role="status"
            aria-live="polite"
            title={saveIndicator.status === 'error' ? saveIndicator.mensagem : undefined}
          >
            <span className="save-status-dot" aria-hidden="true" />
            <span className="save-status-text">{saveLabel}</span>
          </div>
        )}

        {canInstall && (
          <button type="button" className="topbar-install" onClick={onInstall} aria-label="Instalar Vigília como aplicativo">
            <IconInstall />
            <span className="topbar-install-label">Instalar</span>
          </button>
        )}

        <button
          type="button"
          className={`ai-trigger ${settings ? 'is-ready' : 'is-empty'}`}
          onClick={onOpenSettings}
          aria-haspopup="dialog"
          aria-label={
            settings && provider
              ? `Configurações do Mestre de IA. ${provider.nome}, modelo ${settings.config.model}${settings.dev ? ', chave local de desenvolvimento' : ''}`
              : 'Configurar o Mestre de IA'
          }
        >
          {settings && provider ? (
            <>
              <span className="ai-trigger-dot" aria-hidden="true" />
              <span className="ai-trigger-provider">{provider.nomeCurto}</span>
              <span className="ai-trigger-model">{settings.config.model}</span>
              {settings.dev && <span className="ai-trigger-dev">dev local</span>}
              <IconSliders className="ai-trigger-icon" />
            </>
          ) : (
            <>
              <IconSparkles className="ai-trigger-icon" />
              <span className="ai-trigger-full">Configurar Mestre</span>
              <span className="ai-trigger-short">Mestre</span>
            </>
          )}
        </button>

        {showPanels && (
          <button
            type="button"
            className="icon-button compact-only"
            aria-label="Abrir ficha e relações"
            aria-controls="sheet-rail"
            aria-expanded={mobilePanel === 'sheet'}
            onClick={onOpenSheet}
          >
            <IconUser />
          </button>
        )}
      </div>
    </header>
  );
}
