// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  APARENCIAS_SUGERIDAS,
  COMPANHEIRO_SUGESTOES,
  HISTORIAS_SUGERIDAS,
  NOMES_SUGERIDOS,
  preencherSugestaoHistoria,
} from '../content/creationSuggestions';
import { placeholderWorld } from '../content/placeholderWorld';
import type { AIConfig } from '../ai/types';
import {
  characterSheetSchema,
  distribuirAtributosAutomaticamente,
  type CharacterSheet,
} from '../game/character';
import { fichaViajantePlaceholder } from '../game/__fixtures__/characterFixture';
import { CharacterCreation } from './CharacterCreation';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type User = ReturnType<typeof userEvent.setup>;

const CLASSES = placeholderWorld.classesBase;
const GUERREIRO = CLASSES.find((classe) => classe.id === 'guerreiro')!;
const BATEDOR = CLASSES.find((classe) => classe.id === 'batedor')!;

const GEMINI_CONFIG: AIConfig = {
  provider: 'gemini',
  apiKey: 'AIza-chave-ficticia-de-teste',
  model: 'gemini-3.8-flash',
};

function geminiCreationResponse(payload: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } }],
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function geminiErrorResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubCreationFetch(handler: (body: Record<string, unknown>) => Response | Promise<Response>) {
  const mock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return handler(body);
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

function systemPromptOf(body: Record<string, unknown>): string {
  const parts = (body.systemInstruction as { parts?: Array<{ text?: string }> } | undefined)?.parts;
  return parts?.map((part) => part.text ?? '').join('') ?? '';
}

const APARENCIA_ESCOLHIDA = APARENCIAS_SUGERIDAS[0]!.texto;
const HISTORIA_ESCOLHIDA =
  'Cresceu entre os barcos do rio e aprendeu a ouvir o que a água esconde.';
const COMPANHEIRO_ESCOLHIDO = {
  tipo: 'animal' as const,
  nome: 'Corvo',
  descricao: 'Ave de asa marcada que pousa no ombro.',
};

async function continuar(user: User) {
  await user.click(screen.getByRole('button', { name: 'Continuar' }));
}

async function irAtePasso2(user: User, nome = 'Bruna') {
  await user.type(screen.getByLabelText('Nome'), nome);
  await continuar(user);
}

async function irAtePasso3(user: User, nome = 'Bruna') {
  await irAtePasso2(user, nome);
  await user.click(screen.getByRole('radio', { name: 'Mulher' }));
  await continuar(user);
}

async function irAtePasso4(user: User, nome = 'Bruna') {
  await irAtePasso3(user, nome);
  await continuar(user);
}

async function irAtePasso5(user: User, nome = 'Bruna') {
  await irAtePasso4(user, nome);
  await continuar(user);
}

async function criarGuerreiroCompleto(user: User) {
  await irAtePasso2(user, 'Bruna');
  await user.click(screen.getByRole('radio', { name: 'Mulher' }));
  await user.click(screen.getByRole('button', { name: 'Usar sugestão: Cansado do porto' }));
  await continuar(user);

  const historia = screen.getByLabelText('Origem e história');
  await user.clear(historia);
  await user.type(historia, HISTORIA_ESCOLHIDA);
  await continuar(user);

  await user.click(screen.getByRole('radio', { name: 'Animal' }));
  await user.type(screen.getByLabelText('Nome do companheiro'), COMPANHEIRO_ESCOLHIDO.nome);
  await user.type(screen.getByLabelText('Descrição do companheiro'), COMPANHEIRO_ESCOLHIDO.descricao);
  await continuar(user);

  await user.click(screen.getByRole('radio', { name: /Guerreiro —/ }));
  await user.click(screen.getByRole('checkbox', { name: /Acrobacia/ }));
  await user.click(screen.getByRole('checkbox', { name: /Percepção/ }));
  await continuar(user);
}

describe('CharacterCreation — wizard em 6 passos', () => {
  it('abre no passo 1 com progresso acessível, prévia viva e Viajante disponível', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();

    render(<CharacterCreation onComplete={onComplete} />);

    expect(
      screen.getByRole('heading', { name: 'Quem chega à Taberna do Corvo Torto?' }),
    ).toBeInTheDocument();
    const progress = screen.getByRole('progressbar', { name: 'Progresso da criação' });
    expect(progress).toHaveAttribute('aria-valuemin', '1');
    expect(progress).toHaveAttribute('aria-valuemax', '6');
    expect(progress).toHaveAttribute('aria-valuenow', '1');
    expect(progress).toHaveAttribute('aria-valuetext', 'Passo 1 de 6 — Nome');
    expect(document.querySelector('[aria-current="step"]')).toHaveTextContent('Nome');
    expect(screen.getByRole('heading', { name: 'Qual é o seu nome?' })).toBeInTheDocument();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);

    const preview = screen.getByRole('complementary', { name: 'Prévia da ficha' });
    expect(within(preview).getByText('Seu nome')).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Pontos de vida: a definir' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Usar Viajante (Batedor)' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0]?.[0]).toEqual(fichaViajantePlaceholder);
    expect((onComplete.mock.calls[0]?.[0] as CharacterSheet).pvMaximo).toBe(21);
  });

  it('valida cada passo antes de avançar e move o foco para o título ao avançar e voltar', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    await continuar(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Informe um nome de 2 a 40 caracteres.');
    expect(screen.getByRole('heading', { name: 'Qual é o seu nome?' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nome'), 'Bruna');
    await continuar(user);
    const tituloDescricao = screen.getByRole('heading', { name: 'Como você se apresenta?' });
    expect(tituloDescricao).toHaveFocus();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Passo 2 de 6 — Descrição');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    expect(document.querySelector('[aria-current="step"]')).toHaveTextContent('Descrição');

    await continuar(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha uma opção de gênero (ou “Não informar”).');
    expect(screen.getByRole('heading', { name: 'Como você se apresenta?' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('heading', { name: 'Qual é o seu nome?' })).toHaveFocus();
    expect(screen.getByLabelText('Nome')).toHaveValue('Bruna');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  });

  it('oferece chips de nome, gênero segmentado e sugestões de aparência com contador', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    for (const nome of NOMES_SUGERIDOS) {
      expect(screen.getByRole('button', { name: nome })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: 'Helena' }));
    expect(screen.getByLabelText('Nome')).toHaveValue('Helena');

    await continuar(user);
    const genero = screen.getByRole('group', { name: 'Gênero' });
    expect(within(genero).getAllByRole('radio')).toHaveLength(3);
    expect(within(genero).getByRole('radio', { name: 'Homem' })).not.toBeChecked();
    expect(within(genero).getByRole('radio', { name: 'Mulher' })).not.toBeChecked();
    expect(within(genero).getByRole('radio', { name: 'Não informar' })).not.toBeChecked();
    await user.click(within(genero).getByRole('radio', { name: 'Não informar' }));
    expect(within(genero).getByRole('radio', { name: 'Não informar' })).toBeChecked();

    const aparencia = screen.getByLabelText('Aparência');
    expect(aparencia).toHaveAttribute('maxlength', '250');
    expect(screen.getByText('0/250')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Usar sugestão: Cansado do porto' }));
    expect(aparencia).toHaveValue(APARENCIA_ESCOLHIDA);
    expect(screen.getByText(`${APARENCIA_ESCOLHIDA.length}/250`)).toBeInTheDocument();

    await user.clear(aparencia);
    await user.type(aparencia, 'Cabelo curto.');
    expect(screen.getByText('13/250')).toBeInTheDocument();

    await continuar(user);
    expect(screen.getByRole('heading', { name: 'De onde você vem?' })).toHaveFocus();
  });

  it('preenche a história com a sugestão clicável substituindo {nome} e aceita edição até 600', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    await irAtePasso2(user, 'Bruna');
    await user.click(screen.getByRole('radio', { name: 'Mulher' }));
    await continuar(user);

    const historia = screen.getByLabelText('Origem e história');
    expect(historia).toHaveValue('Vale da Cinza');
    expect(historia).toHaveAttribute('maxlength', '600');

    await user.click(screen.getByRole('button', { name: 'Usar sugestão: Dívida no porto' }));
    const esperado = preencherSugestaoHistoria(HISTORIAS_SUGERIDAS[0]!.texto, 'Bruna');
    expect(historia).toHaveValue(esperado);
    expect(esperado).toContain('Bruna');
    expect(esperado).not.toContain('{nome}');

    await continuar(user);
    expect(screen.getByRole('heading', { name: 'Quem viaja com você?' })).toHaveFocus();
  });

  it('companheiro começa em nenhum e revela campos com placeholders e limites por tipo', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    await irAtePasso4(user);
    expect(screen.getByRole('heading', { name: 'Quem viaja com você?' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Nenhum (lobo solitário)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Pessoa' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Animal' })).not.toBeChecked();
    expect(screen.queryByLabelText('Nome do companheiro')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Pessoa' }));
    const nome = screen.getByLabelText('Nome do companheiro');
    const descricao = screen.getByLabelText('Descrição do companheiro');
    expect(nome).toHaveAttribute('placeholder', COMPANHEIRO_SUGESTOES.pessoa.placeholderNome);
    expect(descricao).toHaveAttribute('placeholder', COMPANHEIRO_SUGESTOES.pessoa.placeholderDescricao);
    expect(descricao).toHaveAttribute('maxlength', '250');

    await continuar(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o nome do companheiro (2 a 40 caracteres).');

    await user.type(nome, 'Tia Rosa');
    await user.type(descricao, 'Cuida das ervas e das histórias.');
    expect(screen.getByText('32/250')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Animal' }));
    expect(screen.getByLabelText('Nome do companheiro')).toHaveValue('Tia Rosa');
    expect(screen.getByLabelText('Descrição do companheiro')).toHaveAttribute(
      'placeholder',
      COMPANHEIRO_SUGESTOES.animal.placeholderDescricao,
    );

    await continuar(user);
    expect(screen.getByRole('heading', { name: 'Qual caminho você segue?' })).toHaveFocus();
  });

  it('mostra as quatro classes com FORTE/FRACO/draft, limita perícias e valida o passo', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    await irAtePasso5(user);
    expect(screen.getByRole('heading', { name: 'Qual caminho você segue?' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);

    const cardGuerreiro = screen.getByRole('radio', { name: /Guerreiro —/ }).closest('label') as HTMLElement;
    const escopo = within(cardGuerreiro);
    expect(escopo.getByText('FORTE')).toBeInTheDocument();
    expect(escopo.getByText(GUERREIRO.forte)).toBeInTheDocument();
    expect(escopo.getByText('FRACO')).toBeInTheDocument();
    expect(escopo.getByText(GUERREIRO.fraco)).toBeInTheDocument();
    expect(escopo.getByText('draft')).toBeInTheDocument();

    await continuar(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha uma classe para continuar.');

    await user.click(screen.getByRole('radio', { name: /Guerreiro —/ }));
    expect(screen.getByText('Postura de Escudo')).toBeInTheDocument();
    expect(screen.getByText(/Ainda sem efeito mecânico/)).toBeInTheDocument();
    expect(screen.getByText('Espada curta')).toBeInTheDocument();
    expect(screen.getByText('Escudo de madeira')).toBeInTheDocument();
    expect(screen.getByText('Manto de viagem')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Acrobacia/ })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Percepção/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Furtividade/ })).not.toBeInTheDocument();

    await continuar(user);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escolha 2 perícias diferentes entre as opções de Guerreiro.',
    );

    await user.click(screen.getByRole('checkbox', { name: /Acrobacia/ }));
    await user.click(screen.getByRole('checkbox', { name: /Percepção/ }));
    expect(screen.getByRole('checkbox', { name: /Persuasão/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Sobrevivência/ })).toBeDisabled();
    expect(screen.getByText('2 de 2 escolhidas')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Conjurador —/ }));
    expect(screen.queryByRole('checkbox', { name: /Acrobacia/ })).not.toBeInTheDocument();
    expect(screen.getByText('0 de 2 escolhidas')).toBeInTheDocument();
  });

  it('cria a classe personalizada local, regenera variações e guarda o nome com a mecânica do pacote', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<CharacterCreation onComplete={onComplete} />);

    await irAtePasso5(user);
    await user.click(screen.getByRole('button', { name: 'Crie a sua' }));

    const texto = screen.getByLabelText('Descreva sua classe');
    expect(texto).toHaveAttribute('maxlength', '200');
    await user.click(screen.getByRole('button', { name: 'Gerar classe' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Descreva a classe personalizada em 3 a 200 caracteres.');

    await user.type(texto, 'Uma ladina que vive nas sombras, usa arco e segue rastros');
    await user.click(screen.getByRole('button', { name: 'Gerar classe' }));

    const gerada = screen.getByRole('region', { name: 'Classe personalizada gerada' });
    expect(within(gerada).getByText('Olho da Trilha')).toBeInTheDocument();
    expect(within(gerada).getByText(BATEDOR.forte)).toBeInTheDocument();
    expect(within(gerada).getByText(BATEDOR.fraco)).toBeInTheDocument();
    expect(within(gerada).getByText(/Uma ladina que vive nas sombras/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Acrobacia/ }));
    await user.click(screen.getByRole('checkbox', { name: /Atletismo/ }));

    await user.click(screen.getByRole('button', { name: 'Gerar de novo' }));
    expect(within(gerada).getByText('Sombra do Cais')).toBeInTheDocument();
    expect(within(gerada).queryByText('Olho da Trilha')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Acrobacia/ })).toBeChecked();

    await continuar(user);
    const revisao = screen.getByRole('region', { name: 'Revise sua ficha' });
    expect(within(revisao).getByText('Sombra do Cais')).toBeInTheDocument();
    expect(within(revisao).getByText('Classe personalizada')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    const ficha = onComplete.mock.calls[0]?.[0] as CharacterSheet;
    expect(ficha.classe).toMatchObject({
      id: 'batedor',
      nome: 'Sombra do Cais',
      personalizada: true,
    });
    expect(ficha.classe.descricao).toContain('Uma ladina que vive nas sombras');
    expect(ficha.pvMaximo).toBe(21);
    expect(ficha.defesa).toBe(13);
    expect(ficha.periciasTreinadas).toEqual(['atletismo', 'acrobacia', 'furtividade', 'percepcao']);
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);
  });

  it('revisa a ficha com distribuição automática, permite ajuste manual e cria o Guerreiro completo', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<CharacterCreation onComplete={onComplete} />);

    await criarGuerreiroCompleto(user);
    const tituloRevisao = screen.getByRole('heading', { name: 'Revise sua ficha' });
    expect(tituloRevisao).toHaveFocus();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Passo 6 de 6 — Revisão');
    expect(document.querySelector('[aria-current="step"]')).toHaveTextContent('Revisão');

    const revisao = screen.getByRole('region', { name: 'Revise sua ficha' });
    expect(within(revisao).getByText('Distribuição automática')).toBeInTheDocument();
    expect(within(revisao).getByText('Bruna')).toBeInTheDocument();
    expect(within(revisao).getByText('Mulher')).toBeInTheDocument();
    expect(within(revisao).getByText(APARENCIA_ESCOLHIDA)).toBeInTheDocument();
    expect(within(revisao).getByText(HISTORIA_ESCOLHIDA)).toBeInTheDocument();
    expect(within(revisao).getByText(/Corvo/)).toBeInTheDocument();
    expect(within(revisao).getByText('Guerreiro')).toBeInTheDocument();
    expect(within(revisao).getByText(/Acrobacia/)).toBeInTheDocument();

    const contexto = `${APARENCIA_ESCOLHIDA} ${HISTORIA_ESCOLHIDA} ${COMPANHEIRO_ESCOLHIDO.nome} ${COMPANHEIRO_ESCOLHIDO.descricao}`;
    const esperadoAutomatico = distribuirAtributosAutomaticamente(GUERREIRO, contexto);
    expect(esperadoAutomatico).toEqual({ for: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 });
    const rotulosAtributos: Record<string, string> = {
      for: 'Força',
      des: 'Destreza',
      con: 'Constituição',
      int: 'Inteligência',
      sab: 'Sabedoria',
      car: 'Carisma',
    };
    for (const [atributo, valor] of Object.entries(esperadoAutomatico)) {
      expect(screen.getByLabelText(rotulosAtributos[atributo]!)).toHaveValue(String(valor));
    }
    const preview = screen.getByRole('complementary', { name: 'Prévia da ficha' });
    expect(within(preview).getByText('Guerreiro · Nível 1')).toBeInTheDocument();
    expect(within(preview).getByText('Bruna')).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Pontos de vida: 25 de 25' })).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Defesa: 15' })).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Iniciativa: +2' })).toBeInTheDocument();

    const forca = screen.getByLabelText('Força');
    await user.selectOptions(forca, '14');
    expect(screen.getByLabelText('Força')).toHaveValue('14');
    expect(screen.getByLabelText('Destreza')).toHaveValue('15');
    expect(within(revisao).getByText('Ajuste manual ativo')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restaurar automática' }));
    expect(screen.getByLabelText('Força')).toHaveValue('15');
    expect(screen.getByLabelText('Destreza')).toHaveValue('14');
    expect(within(revisao).getByText('Distribuição automática')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Força'), '14');
    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const ficha = onComplete.mock.calls[0]?.[0] as CharacterSheet;
    expect(ficha).toMatchObject({
      nome: 'Bruna',
      genero: 'mulher',
      aparencia: APARENCIA_ESCOLHIDA,
      origem: HISTORIA_ESCOLHIDA,
      companheiro: COMPANHEIRO_ESCOLHIDO,
      nivel: 1,
      pvAtual: 25,
      pvMaximo: 25,
      defesa: 15,
      iniciativa: 2,
      classe: { id: 'guerreiro', nome: 'Guerreiro', personalizada: false },
    });
    expect(ficha.atributos).toEqual({ for: 14, des: 15, con: 13, int: 12, sab: 10, car: 8 });
    expect(ficha.periciasTreinadas).toEqual(['atletismo', 'acrobacia', 'percepcao', 'intimidacao']);
    expect(ficha.inventario.map((item) => item.nome)).toEqual([
      'Espada curta',
      'Escudo de madeira',
      'Manto de viagem',
    ]);
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);
  });

  it('atualiza a prévia ao vivo durante os passos intermediários', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} />);

    await irAtePasso5(user);
    const preview = screen.getByRole('complementary', { name: 'Prévia da ficha' });
    expect(within(preview).getByText('Bruna')).toBeInTheDocument();
    expect(within(preview).getByText('Classe a escolher')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Guerreiro —/ }));
    expect(within(preview).getByText('Guerreiro · Nível 1')).toBeInTheDocument();
    expect(within(preview).getByRole('group', { name: 'Pontos de vida: a definir' })).toBeInTheDocument();
  });

  it('sugere nomes locais de fantasia sem assistência de IA no passo 1', async () => {
    const user = userEvent.setup();
    render(<CharacterCreation onComplete={vi.fn()} aiConfig={GEMINI_CONFIG} />);

    const grupo = screen.getByRole('group', { name: 'Nomes sugeridos' });
    expect(within(grupo).getAllByRole('button').length).toBeGreaterThanOrEqual(6);
    expect(screen.queryByText(/Assistência de IA/)).not.toBeInTheDocument();
    await user.click(within(grupo).getByRole('button', { name: 'Helena' }));
    expect(screen.getByLabelText('Nome')).toHaveValue('Helena');
  });

  it('interpreta a aparência digitada com IA e só aplica depois da confirmação', async () => {
    const user = userEvent.setup();
    const refinada = 'Olhos cinzentos e casaco de lã gasto, com postura de quem observa a porta.';
    const fetchMock = stubCreationFetch(() => geminiCreationResponse({ texto: refinada }));
    render(<CharacterCreation onComplete={vi.fn()} aiConfig={GEMINI_CONFIG} />);

    await irAtePasso2(user, 'Bruna');
    const aparencia = screen.getByLabelText('Aparência');
    await user.type(aparencia, 'jovem de olhos cinzentos e casaco gasto');
    await user.click(screen.getByRole('button', { name: 'Interpretar aparência com IA' }));

    const proposta = await screen.findByRole('region', { name: 'Proposta de aparência da IA' });
    expect(within(proposta).getByText(refinada)).toBeInTheDocument();
    expect(aparencia).toHaveValue('jovem de olhos cinzentos e casaco gasto');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    expect(systemPromptOf(body)).toContain('assistente de criação');
    expect(systemPromptOf(body)).toContain('aparência');

    await user.click(within(proposta).getByRole('button', { name: 'Aplicar à aparência' }));
    expect(aparencia).toHaveValue(refinada);
    expect(screen.queryByRole('region', { name: 'Proposta de aparência da IA' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('descarta a proposta de aparência e mostra erro amigável da IA sem alterar o campo', async () => {
    const user = userEvent.setup();
    let chamada = 0;
    stubCreationFetch(() => {
      chamada += 1;
      if (chamada === 1) {
        return geminiCreationResponse({ texto: 'Versão refinada pela IA.' });
      }
      return geminiErrorResponse({ error: { message: 'API key not valid' } }, 400);
    });
    render(<CharacterCreation onComplete={vi.fn()} aiConfig={GEMINI_CONFIG} />);

    await irAtePasso2(user, 'Bruna');
    const aparencia = screen.getByLabelText('Aparência');
    await user.type(aparencia, 'cabelo curto e olhar atento');

    await user.click(screen.getByRole('button', { name: 'Interpretar aparência com IA' }));
    const proposta = await screen.findByRole('region', { name: 'Proposta de aparência da IA' });
    await user.click(within(proposta).getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByRole('region', { name: 'Proposta de aparência da IA' })).not.toBeInTheDocument();
    expect(aparencia).toHaveValue('cabelo curto e olhar atento');

    await user.click(screen.getByRole('button', { name: 'Interpretar aparência com IA' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('A chave foi recusada pelo Google Gemini.');
    expect(alerta).toHaveTextContent(/Confira se copiou a chave inteira/);
    expect(aparencia).toHaveValue('cabelo curto e olhar atento');
  });

  it('interpreta a história digitada com IA e só substitui o campo após confirmação', async () => {
    const user = userEvent.setup();
    const refinada =
      'Bruna foi templária até abandonar a ordem, e chegou ao valo com uma pergunta guardada.';
    const fetchMock = stubCreationFetch(() => geminiCreationResponse({ texto: refinada }));
    render(<CharacterCreation onComplete={vi.fn()} aiConfig={GEMINI_CONFIG} />);

    await irAtePasso3(user, 'Bruna');
    const historia = screen.getByLabelText('Origem e história');
    await user.clear(historia);
    await user.type(historia, 'templária que abandonou a ordem');
    await user.click(screen.getByRole('button', { name: 'Interpretar história com IA' }));

    const proposta = await screen.findByRole('region', { name: 'Proposta de história da IA' });
    expect(within(proposta).getByText(refinada)).toBeInTheDocument();
    expect(historia).toHaveValue('templária que abandonou a ordem');

    await user.click(within(proposta).getByRole('button', { name: 'Aplicar à história' }));
    expect(historia).toHaveValue(refinada);
    expect(screen.queryByRole('region', { name: 'Proposta de história da IA' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('interpreta a classe personalizada com IA, exibe a proposta e só aplica após confirmação', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const propostaIA = {
      nome: 'Arqueiro Arcano',
      descricao: 'Um arqueiro que canaliza magia pela ponta das flechas e enxerga rastros na cinza.',
      pacoteId: 'batedor',
      armasIniciais: ['Arco élfico', 'Flechas de prata'],
      magiasIniciais: ['Flecha de luz'],
    };
    const fetchMock = stubCreationFetch(() => geminiCreationResponse(propostaIA));
    render(<CharacterCreation onComplete={onComplete} aiConfig={GEMINI_CONFIG} />);

    await irAtePasso5(user, 'Bruna');
    await user.click(screen.getByRole('button', { name: 'Crie a sua' }));
    await user.type(screen.getByLabelText('Descreva sua classe'), 'arqueiro com poderes mágicos');
    await user.click(screen.getByRole('button', { name: 'Interpretar classe com IA' }));

    const proposta = await screen.findByRole('region', { name: 'Proposta de classe da IA' });
    expect(within(proposta).getByText('Arqueiro Arcano')).toBeInTheDocument();
    expect(within(proposta).getByText(/Base mecânica: Batedor/)).toBeInTheDocument();
    expect(within(proposta).getByText('Arco élfico')).toBeInTheDocument();
    expect(within(proposta).getByText('Flechas de prata')).toBeInTheDocument();
    expect(within(proposta).getByText('Flecha de luz')).toBeInTheDocument();
    expect(within(proposta).getByText(BATEDOR.forte)).toBeInTheDocument();
    expect(within(proposta).getByText(BATEDOR.fraco)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Classe personalizada gerada' })).not.toBeInTheDocument();
    const preview = screen.getByRole('complementary', { name: 'Prévia da ficha' });
    expect(within(preview).getByText('Classe a escolher')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    expect(systemPromptOf(body)).toContain('classe personalizada');
    expect(systemPromptOf(body)).toContain('"armasIniciais"');

    await user.click(within(proposta).getByRole('button', { name: 'Aplicar proposta' }));
    const gerada = screen.getByRole('region', { name: 'Classe personalizada gerada' });
    expect(within(gerada).getByText('Arqueiro Arcano')).toBeInTheDocument();
    expect(within(gerada).getByText('Arco élfico')).toBeInTheDocument();
    expect(within(gerada).getByText('Flecha de luz')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Proposta de classe da IA' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Acrobacia/ }));
    await user.click(screen.getByRole('checkbox', { name: /Atletismo/ }));
    await continuar(user);
    await user.click(screen.getByRole('button', { name: 'Iniciar aventura' }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const ficha = onComplete.mock.calls[0]?.[0] as CharacterSheet;
    expect(ficha.classe).toMatchObject({
      id: 'batedor',
      nome: 'Arqueiro Arcano',
      personalizada: true,
      descricao: propostaIA.descricao,
      armasIniciais: ['Arco élfico', 'Flechas de prata'],
      magiasIniciais: ['Flecha de luz'],
    });
    expect(ficha.pvMaximo).toBe(21);
    expect(ficha.defesa).toBe(13);
    expect(characterSheetSchema.safeParse(ficha).success).toBe(true);
  });

  it('explica a indisponibilidade da IA sem chave ou offline e mantém as sugestões locais', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(<CharacterCreation onComplete={vi.fn()} />);
    await irAtePasso2(user, 'Bruna');
    expect(screen.getByText(/A IA é opcional\. Sem uma chave configurada/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Interpretar aparência com IA' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Usar sugestão: Cansado do porto' })).toBeInTheDocument();
    unmount();

    render(<CharacterCreation onComplete={vi.fn()} aiConfig={GEMINI_CONFIG} isOnline={false} />);
    await irAtePasso2(user, 'Bruna');
    expect(screen.getByText(/Você está offline\. A assistência de IA precisa de conexão/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Interpretar aparência com IA' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Usar sugestão: Cansado do porto' }));
    expect(screen.getByLabelText('Aparência')).toHaveValue(APARENCIA_ESCOLHIDA);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('oferece abrir as configurações de IA quando ainda não há chave', async () => {
    const user = userEvent.setup();
    const onOpenSettings = vi.fn();
    render(<CharacterCreation onComplete={vi.fn()} onOpenSettings={onOpenSettings} />);

    await irAtePasso2(user, 'Bruna');
    await user.click(screen.getByRole('button', { name: 'Configurar IA' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
