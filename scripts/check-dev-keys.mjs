// Diagnóstico das chaves locais de desenvolvimento (D-019).
// Imprime APENAS presença/ausência — nunca valores, tamanhos ou trechos.
// Uso: node scripts/check-dev-keys.mjs [caminho-do-env]  (padrão: ./.env.local)
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const EXPECTED = ['VIGILIA_DEV_GEMINI_KEY', 'VIGILIA_DEV_OPENROUTER_KEY'];
const WRONG_NAME_HINTS = ['VITE_GEMINI', 'GEMINI_API_KEY', 'VITE_OPENROUTER', 'OPENROUTER_API_KEY'];

const envPath = resolve(process.argv[2] ?? '.env.local');

console.log(`Arquivo: ${envPath}`);
if (!existsSync(envPath)) {
  console.log('Resultado: .env.local NÃO encontrado.');
  console.log('Crie copiando .env.example para .env.local, preencha as chaves você mesmo');
  console.log('e REINICIE o `npm run dev` (o Vite lê o arquivo só na inicialização).');
  process.exit(0);
}

const present = new Map(EXPECTED.map((name) => [name, false]));
const wrongNames = new Set();

for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) continue;
  const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (!match) continue;
  const [, name, value] = match;
  const hasValue = value.replace(/^['"]|['"]$/g, '').trim().length > 0;
  if (present.has(name)) {
    present.set(name, hasValue);
  }
  for (const hint of WRONG_NAME_HINTS) {
    if (name === hint || name.startsWith(`${hint}_`)) {
      wrongNames.add(name);
    }
  }
}

for (const name of EXPECTED) {
  console.log(`${name}: ${present.get(name) ? 'PRESENTE' : 'ausente/vazia'}`);
}

if (wrongNames.size > 0) {
  console.log(`Nomes não reconhecidos (o Vite só lê VIGILIA_DEV_*): ${[...wrongNames].join(', ')}`);
}

console.log('Lembretes: reinicie `npm run dev` após criar/editar o arquivo;');
console.log('preview/build/publicado nunca recebem estas chaves (por desenho).');
