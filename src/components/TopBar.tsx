import { getProviderInfo } from '../ai/providers/catalog';
import type { LoadedAISettings } from '../ai/keyStore';
import { BrandMark } from './BrandMark';
import { IconBook, IconInstall, IconSliders, IconSparkles, IconUser } from './Icons';

interface TopBarProps {
  settings: LoadedAISettings | null;
  mobilePanel: 'adventure' | 'sheet' | null;
  onOpenAdventure: () => void;
  onOpenSheet: () => void;
  onOpenSettings: () => void;
  canInstall: boolean;
  onInstall: () => void;
  showPanels: boolean;
}

export function TopBar({
  settings,
  mobilePanel,
  onOpenAdventure,
  onOpenSheet,
  onOpenSettings,
  canInstall,
  onInstall,
  showPanels,
}: TopBarProps) {
  const provider = settings ? getProviderInfo(settings.config.provider) : null;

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
