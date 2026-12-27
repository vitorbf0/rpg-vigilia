/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/**
 * Chaves locais de desenvolvimento injetadas por `vite.config.ts` somente em
 * `vite` (serve + development). Em build, preview, testes e produção o valor é
 * `null` — nenhuma chave entra no bundle.
 */
declare const __VIGILIA_DEV_KEYS__: { gemini: string; openrouter: string } | null | undefined;
