import { useCallback } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export interface PwaUpdate {
  needRefresh: boolean;
  updateNow: () => void;
  dismiss: () => void;
}

/**
 * Registra o service worker em modo `prompt`: a aba nunca recarrega sozinha.
 * A atualização só acontece quando o jogador confirma no banner (e o App
 * bloqueia essa confirmação enquanto há um fluxo ativo).
 */
export function usePwaUpdate(): PwaUpdate {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const updateNow = useCallback(() => {
    void updateServiceWorker(true);
  }, [updateServiceWorker]);

  const dismiss = useCallback(() => {
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  return { needRefresh, updateNow, dismiss };
}
