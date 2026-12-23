import { describe, expect, it } from 'vitest';
import { parseJsonObject } from './json';

describe('parseJsonObject', () => {
  it('lê JSON puro', () => {
    expect(parseJsonObject('{"ok":true}')).toEqual({ ok: true });
  });

  it('remove cercas markdown', () => {
    expect(parseJsonObject('```json\n{"ok":true}\n```')).toEqual({ ok: true });
  });

  it('extrai o primeiro objeto quando o modelo adiciona texto ao redor', () => {
    const raw = 'Claro! Aqui está:\n{"narracao":"Ele diz: \\"não\\" e sorri.","sugestoes":[]}\nFim.';
    expect(parseJsonObject(raw)).toEqual({
      narracao: 'Ele diz: "não" e sorri.',
      sugestoes: [],
    });
  });

  it('não confunde chaves dentro de strings', () => {
    expect(parseJsonObject('{"texto":"uma { chave } solta"}')).toEqual({
      texto: 'uma { chave } solta',
    });
  });

  it('falha quando não há JSON válido', () => {
    expect(() => parseJsonObject('O Mestre não obedeceu ao formato.')).toThrow(SyntaxError);
    expect(() => parseJsonObject('{"faltando": ')).toThrow(SyntaxError);
  });
});
