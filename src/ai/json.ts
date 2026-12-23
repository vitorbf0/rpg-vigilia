function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced?.[1]?.trim() ?? trimmed;
}

function findFirstBalancedObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, index + 1);
      }
    }
  }

  return null;
}

/**
 * Extrai o primeiro objeto JSON de uma resposta de modelo, tolerando blocos
 * markdown e texto antes/depois — sem tentar "adivinhar" campos ausentes.
 */
export function parseJsonObject(raw: string): unknown {
  const cleaned = stripCodeFence(raw);
  const candidates = [cleaned];
  const balanced = findFirstBalancedObject(cleaned);

  if (balanced && balanced !== cleaned) {
    candidates.push(balanced);
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // Tenta o próximo candidato.
    }
  }

  throw new SyntaxError('Não foi possível encontrar um objeto JSON válido na resposta.');
}

export function formatSchemaIssues(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): string {
  return issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : 'raiz';
      return `${path}: ${issue.message}`;
    })
    .join('; ')
    .slice(0, 500);
}
