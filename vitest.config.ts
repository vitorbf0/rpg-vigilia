import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    restoreMocks: true,
    // Testes de wizard com userEvent/jsdom passam de 5 s sob carga de 25 workers.
    testTimeout: 15000,
  },
});
