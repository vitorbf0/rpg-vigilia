import { useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';

/**
 * Dublê de `virtual:pwa-register/react` para o Vitest (aliased em vitest.config.ts).
 * Simula o ciclo do service worker em modo prompt sem navegador real.
 */

let needRefreshState = false;
let offlineReadyState = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function resolver(valor: SetStateAction<boolean>, atual: boolean): boolean {
  return typeof valor === 'function' ? valor(atual) : valor;
}

export const pwaMock = {
  updateCalls: [] as Array<boolean | undefined>,

  reset() {
    needRefreshState = false;
    offlineReadyState = false;
    pwaMock.updateCalls = [];
    emit();
  },

  setNeedRefresh(valor: boolean) {
    needRefreshState = valor;
    emit();
  },

  setOfflineReady(valor: boolean) {
    offlineReadyState = valor;
    emit();
  },

  async updateServiceWorker(reloadPage?: boolean) {
    pwaMock.updateCalls.push(reloadPage);
    needRefreshState = false;
    emit();
  },
};

export function useRegisterSW() {
  const needRefresh = useSyncExternalStore(subscribe, () => needRefreshState);
  const offlineReady = useSyncExternalStore(subscribe, () => offlineReadyState);

  const setNeedRefresh: Dispatch<SetStateAction<boolean>> = (valor) => {
    pwaMock.setNeedRefresh(resolver(valor, needRefreshState));
  };
  const setOfflineReady: Dispatch<SetStateAction<boolean>> = (valor) => {
    pwaMock.setOfflineReady(resolver(valor, offlineReadyState));
  };

  return {
    needRefresh: [needRefresh, setNeedRefresh] as [boolean, Dispatch<SetStateAction<boolean>>],
    offlineReady: [offlineReady, setOfflineReady] as [boolean, Dispatch<SetStateAction<boolean>>],
    updateServiceWorker: pwaMock.updateServiceWorker,
  };
}
