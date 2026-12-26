export const AI_PROVIDER_IDS = ['gemini', 'openrouter'] as const;
export type AIProviderId = (typeof AI_PROVIDER_IDS)[number];

export interface AIModelPreset {
  id: string;
  label: string;
  note: string;
}

export interface AIProviderInfo {
  id: AIProviderId;
  nome: string;
  nomeCurto: string;
  mecanismo: string;
  descricao: string;
  modeloPadrao: string;
  modelos: AIModelPreset[];
  obterChaveUrl: string;
  notaCota: string;
}

/**
 * Camadas gratuitas mudam com frequência. Os presets ficam em um único lugar
 * para serem atualizados sem tocar na interface ou no cliente de IA.
 */
export const AI_PROVIDERS: Record<AIProviderId, AIProviderInfo> = {
  gemini: {
    id: 'gemini',
    nome: 'Google Gemini',
    nomeCurto: 'Gemini',
    mecanismo: 'Google AI Studio',
    descricao: 'Chave gratuita do AI Studio. Costuma ser a opção mais direta para começar.',
    modeloPadrao: 'gemini-3.8-flash',
    modelos: [
      {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash',
        note: 'Equilíbrio entre qualidade e velocidade',
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite',
        note: 'Mais leve, para cotas apertadas',
      },
      {
        id: 'gemini-3.6-flash',
        label: 'Gemini 3.6 Flash',
        note: 'Alternativa estável',
      },
    ],
    obterChaveUrl: 'https://aistudio.google.com/app/apikey',
    notaCota:
      'Crie a chave em um projeto sem faturamento. As cotas gratuitas variam por modelo e podem ser bem baixas.',
  },
  openrouter: {
    id: 'openrouter',
    nome: 'OpenRouter',
    nomeCurto: 'OpenRouter',
    mecanismo: 'Modelos :free',
    descricao: 'Um catálogo de modelos gratuitos com uma única chave. Boa alternativa quando a cota do Gemini acaba.',
    modeloPadrao: 'nvidia/nemotron-3.5-super-vl:free',
    modelos: [
      {
        id: 'nvidia/nemotron-3.5-super-vl:free',
        label: 'Nemotron 3.5 Super VL (free)',
        note: 'Modelo multimodal com raciocínio; padrão recomendado',
      },
      {
        id: 'nvidia/nemotron-3.5-lightning:free',
        label: 'Nemotron 3.5 Lightning (free)',
        note: 'Rápido, com raciocínio; alternativa ao Super VL',
      },
      {
        id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
        label: 'Nemotron 3 Nano Omni 30B (free)',
        note: 'Menor e omni; sujeito a limites do provedor',
      },
      {
        id: 'z-ai/glm-5.3:free',
        label: 'GLM 5.3 (free)',
        note: 'Modelo geral com saída estruturada',
      },
      {
        id: 'openrouter/free',
        label: 'Roteador gratuito',
        note: 'Sorteia um modelo :free; desempenho e limites variam',
      },
      {
        id: 'google/gemma-4-31b-it:free',
        label: 'Gemma 4 31B (free)',
        note: 'Alternativa aberta do Google; sujeita a limites do provedor',
      },
    ],
    obterChaveUrl: 'https://openrouter.ai/settings/keys',
    notaCota:
      'Modelos :free têm limites de requisições por minuto e por dia. Um 429 também pode vir do provedor do modelo, não só da sua cota. Confira as regras de privacidade da conta.',
  },
};

export function getProviderInfo(id: AIProviderId): AIProviderInfo {
  return AI_PROVIDERS[id];
}

export function getDefaultModel(id: AIProviderId): string {
  return AI_PROVIDERS[id].modeloPadrao;
}
