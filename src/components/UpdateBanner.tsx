import { IconDownload } from './Icons';

interface UpdateBannerProps {
  blocked: boolean;
  onUpdate: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ blocked, onUpdate, onDismiss }: UpdateBannerProps) {
  return (
    <div className="update-banner">
      <div className="update-banner-copy">
        <IconDownload aria-hidden="true" />
        <p className="update-banner-text" role="status" aria-live="polite">
          <strong>Nova versão do Vigília disponível.</strong>{' '}
          <span id="update-banner-reason">
            {blocked
              ? 'Termine o turno atual para atualizar sem perder o progresso.'
              : 'Atualize agora para carregar as melhorias mais recentes.'}
          </span>
        </p>
      </div>
      <div className="update-banner-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onUpdate}
          disabled={blocked}
          aria-describedby={blocked ? 'update-banner-reason' : undefined}
        >
          Atualizar agora
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDismiss}>
          Depois
        </button>
      </div>
    </div>
  );
}
