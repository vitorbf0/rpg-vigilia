import { useEffect, useRef, useState, type FormEvent } from 'react';
import { testConnection, type ConnectionTestOutcome } from '../ai/client';
import { toAIRequestError, type AIRequestError } from '../ai/errors';
import { getDevKeyForProvider, type LoadedAISettings } from '../ai/keyStore';
import { AI_PROVIDER_IDS, getDefaultModel, getProviderInfo } from '../ai/providers/catalog';
import { aiConfigSchema, type AIConfig, type AIProviderId } from '../ai/types';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import { formatLatency } from '../lib/format';
import {
  IconAlert,
  IconCheck,
  IconChevronDown,
  IconExternal,
  IconEye,
  IconEyeOff,
  IconShieldCheck,
  IconSparkles,
  IconTrash,
  IconX,
} from './Icons';

interface SettingsPanelProps {
  current: LoadedAISettings | null;
  hasPendingAction: boolean;
  modoEconomico: boolean;
  onModoEconomicoChange: (ativo: boolean) => void;
  onClose: () => void;
  onSave: (config: AIConfig, remember: boolean) => void;
  onRemove: () => void;
}

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'success'; outcome: ConnectionTestOutcome }
  | { status: 'error'; error: AIRequestError };

const CUSTOM_MODEL = '__custom__';

function isPresetModel(provider: AIProviderId, model: string): boolean {
  return getProviderInfo(provider).modelos.some((preset) => preset.id === model);
}

export function SettingsPanel({
  current,
  hasPendingAction,
  modoEconomico,
  onModoEconomicoChange,
  onClose,
  onSave,
  onRemove,
}: SettingsPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const customModelRef = useRef<HTMLInputElement>(null);
  const testResultRef = useRef<HTMLDivElement>(null);
  const testRunRef = useRef(0);

  const initialProvider: AIProviderId = current?.config.provider ?? 'gemini';
  const savedModel = current?.config.model ?? '';
  const savedModelIsPreset = current ? isPresetModel(initialProvider, savedModel) : true;

  const [provider, setProvider] = useState<AIProviderId>(initialProvider);
  const [apiKey, setApiKey] = useState(current?.config.apiKey ?? '');
  const [remember, setRemember] = useState(current?.remember ?? false);
  const [modelChoice, setModelChoice] = useState<string>(() => {
    if (!current) {
      return getDefaultModel(initialProvider);
    }
    return savedModelIsPreset ? savedModel : CUSTOM_MODEL;
  });
  const [customModel, setCustomModel] = useState(savedModelIsPreset ? '' : savedModel);
  const [keyVisible, setKeyVisible] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });

  useDialogBehavior(true, panelRef, onClose);

  useEffect(
    () => () => {
      // Invalida qualquer teste em andamento quando o painel fecha.
      testRunRef.current += 1;
    },
    [],
  );

  // O resultado do teste nasce abaixo do botão; rola até ele para ficar visível.
  useEffect(() => {
    if (testState.status !== 'success' && testState.status !== 'error') {
      return;
    }
    const result = testResultRef.current;
    if (!result || typeof result.scrollIntoView !== 'function') {
      return;
    }
    const reduceMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    result.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [testState.status]);

  const providerInfo = getProviderInfo(provider);
  const selectedPreset = providerInfo.modelos.find((preset) => preset.id === modelChoice);
  const selectedModel = modelChoice === CUSTOM_MODEL ? customModel.trim() : modelChoice;
  const keyHasError = formError !== null && apiKey.trim() === '';
  const modelHasError = formError !== null && selectedModel === '';
  const devKey = getDevKeyForProvider(provider);
  const usingDevKey = devKey !== '' && apiKey.trim() === devKey;

  function invalidateFeedback() {
    testRunRef.current += 1;
    setTestState((previous) => (previous.status === 'idle' ? previous : { status: 'idle' }));
    setFormError(null);
  }

  function selectProvider(nextProvider: AIProviderId) {
    if (nextProvider === provider) {
      return;
    }
    setProvider(nextProvider);
    setModelChoice(getDefaultModel(nextProvider));
    setCustomModel('');
    setApiKey(getDevKeyForProvider(nextProvider));
    setKeyVisible(false);
    invalidateFeedback();
  }

  function handleKeyChange(value: string) {
    setApiKey(value);
    invalidateFeedback();
  }

  function handleUseDevKey() {
    if (!devKey) {
      return;
    }
    setApiKey(devKey);
    setKeyVisible(false);
    invalidateFeedback();
  }

  function handleModelChoice(value: string) {
    setModelChoice(value);
    invalidateFeedback();
  }

  function handleCustomModel(value: string) {
    setCustomModel(value);
    invalidateFeedback();
  }

  function buildConfig(): AIConfig | null {
    if (!apiKey.trim()) {
      setFormError('Informe sua chave de API para continuar.');
      keyInputRef.current?.focus();
      return null;
    }

    if (!selectedModel) {
      setFormError(
        modelChoice === CUSTOM_MODEL
          ? 'Informe o ID do modelo personalizado.'
          : 'Selecione um modelo para continuar.',
      );
      customModelRef.current?.focus();
      return null;
    }

    const parsed = aiConfigSchema.safeParse({ provider, apiKey, model: selectedModel });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Confira os dados informados.');
      return null;
    }

    setFormError(null);
    return parsed.data;
  }

  async function handleTest() {
    if (testState.status === 'testing') {
      return;
    }

    const config = buildConfig();
    if (!config) {
      return;
    }

    const runId = testRunRef.current + 1;
    testRunRef.current = runId;
    setTestState({ status: 'testing' });

    try {
      const outcome = await testConnection(config);
      if (testRunRef.current !== runId) {
        return;
      }
      setTestState({ status: 'success', outcome });
    } catch (error) {
      if (testRunRef.current !== runId) {
        return;
      }
      setTestState({ status: 'error', error: toAIRequestError(error) });
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = buildConfig();
    if (!config) {
      return;
    }
    onSave(config, remember);
  }

  const submitLabel = hasPendingAction ? 'Salvar e enviar ação' : 'Salvar e usar';

  return (
    <div className="modal-root">
      <div className="modal-scrim" aria-hidden="true" onMouseDown={onClose} />
      <aside
        className="settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        aria-describedby="settings-intro"
        ref={panelRef}
        tabIndex={-1}
      >
        <header className="settings-head">
          <div>
            <p className="settings-kicker">Mestre de IA</p>
            <h2 className="settings-title" id="settings-title">
              Sua chave, seu Mestre
            </h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar configurações">
            <IconX aria-hidden="true" />
          </button>
        </header>

        <form className="settings-form" onSubmit={handleFormSubmit} noValidate>
          <div className="settings-scroll">
            <p className="settings-intro" id="settings-intro">
              A Vigília não tem chave de IA própria. Conecte uma conta gratuita do provedor que preferir: a
              chave fica neste navegador e as mensagens vão direto para ele.
            </p>

            {usingDevKey && (
              <p className="dev-key-note" role="note">
                <IconShieldCheck aria-hidden="true" />
                <span>
                  Chave local de desenvolvimento carregada de <code>.env.local</code>. Ela só existe neste
                  servidor local e fica fora do build de produção.
                </span>
              </p>
            )}

            <section className="form-section" aria-labelledby="provider-label">
              <div className="field-head">
                <span className="field-label" id="provider-label">
                  Provedor
                </span>
                <span className="field-note">Gemini é o principal; OpenRouter é a alternativa.</span>
              </div>
              <div className="provider-grid" role="radiogroup" aria-labelledby="provider-label">
                {AI_PROVIDER_IDS.map((id) => {
                  const info = getProviderInfo(id);
                  const selected = provider === id;
                  return (
                    <label className={`provider-card ${selected ? 'is-selected' : ''}`} key={id}>
                      <input
                        type="radio"
                        name="ai-provider"
                        value={id}
                        checked={selected}
                        onChange={() => selectProvider(id)}
                        className="provider-input"
                      />
                      <span className="provider-radio" aria-hidden="true" />
                      <span className="provider-copy">
                        <span className="provider-name-row">
                          <span className="provider-name">{info.nome}</span>
                          <span className="provider-role">{id === 'gemini' ? 'Principal' : 'Alternativa'}</span>
                        </span>
                        <span className="provider-mechanism">{info.mecanismo}</span>
                        <span className="provider-desc">{info.descricao}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="form-section" aria-labelledby="key-label">
              <div className="field-head">
                <label className="field-label" id="key-label" htmlFor="api-key">
                  Chave de API
                </label>
                <a
                  className="field-link"
                  href={providerInfo.obterChaveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Obter chave gratuita
                  <IconExternal aria-hidden="true" />
                </a>
              </div>
              <div className={`key-field ${keyHasError ? 'is-invalid' : ''}`}>
                <input
                  id="api-key"
                  ref={keyInputRef}
                  data-autofocus
                  type={keyVisible ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(event) => handleKeyChange(event.target.value)}
                  placeholder={provider === 'gemini' ? 'Cole sua chave do AI Studio' : 'Cole sua chave sk-or-…'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={keyHasError || undefined}
                  aria-describedby="key-help"
                />
                <button
                  type="button"
                  className="key-toggle"
                  onClick={() => setKeyVisible((visible) => !visible)}
                  aria-label={keyVisible ? 'Ocultar chave' : 'Mostrar chave'}
                  aria-pressed={keyVisible}
                >
                  {keyVisible ? <IconEyeOff aria-hidden="true" /> : <IconEye aria-hidden="true" />}
                </button>
              </div>
              {devKey && !usingDevKey && (
                <div className="dev-key-action">
                  <p className="field-help">
                    Há uma chave de desenvolvimento para este provedor em <code>.env.local</code> (só neste
                    servidor local). Usar preenche o campo sem salvar nada ainda.
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleUseDevKey}>
                    Usar chave de desenvolvimento
                  </button>
                </div>
              )}
              <p className="field-help" id="key-help">
                {provider === 'gemini'
                  ? 'Costuma começar com “AIza”. Você cria a chave em aistudio.google.com/app/apikey.'
                  : 'Começa com “sk-or-”. Você cria a chave em openrouter.ai/settings/keys.'}
              </p>
            </section>

            <section className="form-section" aria-labelledby="model-label">
              <label className="field-label" id="model-label" htmlFor="model-select">
                Modelo
              </label>
              <div className="select-wrap">
                <select
                  id="model-select"
                  className="select-input"
                  value={modelChoice}
                  onChange={(event) => handleModelChoice(event.target.value)}
                  aria-describedby="model-help"
                >
                  {providerInfo.modelos.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                  <option value={CUSTOM_MODEL}>Outro modelo (digitar ID)…</option>
                </select>
                <IconChevronDown className="select-chevron" aria-hidden="true" />
              </div>

              {modelChoice === CUSTOM_MODEL && (
                <input
                  id="custom-model"
                  ref={customModelRef}
                  className={`text-input ${modelHasError ? 'is-invalid' : ''}`}
                  type="text"
                  value={customModel}
                  onChange={(event) => handleCustomModel(event.target.value)}
                  placeholder={provider === 'gemini' ? 'ex.: gemini-3.8-flash' : 'ex.: openrouter/free'}
                  aria-label="ID do modelo personalizado"
                  aria-invalid={modelHasError || undefined}
                  aria-describedby="model-help"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              )}

              {selectedPreset && <p className="field-help field-help-preset">{selectedPreset.note}.</p>}
              <p className="field-help" id="model-help">
                {providerInfo.notaCota}
              </p>
            </section>

            <section className="form-section economy-section" aria-labelledby="economy-heading">
              <h3 className="field-label" id="economy-heading">
                Cota e requisições
              </h3>
              <label className="remember-option">
                <input
                  type="checkbox"
                  checked={modoEconomico}
                  onChange={(event) => onModoEconomicoChange(event.target.checked)}
                  aria-describedby="economy-help"
                />
                <span className="remember-copy">
                  <span className="remember-title">Modo econômico</span>
                  <span className="remember-help" id="economy-help">
                    Ações com teste usam 1 requisição da sua cota em vez de 2: o Ruleset resolve o teste e a
                    IA não narra um desfecho separado. Vale a partir do próximo turno e fica salvo só neste
                    navegador (não entra na chave nem em exportações).
                  </span>
                </span>
              </label>
            </section>

            <section className="form-section privacy-section" aria-label="Privacidade e segurança">
              <div className="privacy-box">
                <IconShieldCheck className="privacy-icon" aria-hidden="true" />
                <div>
                  <p className="privacy-title">A chave não passa pela Vigília.</p>
                  <p className="privacy-text">
                    O site é estático: seu navegador envia a requisição direto ao provedor escolhido. Não há
                    servidor nosso, coleta de chave nem inclusão dela em arquivos de exportação da partida.
                  </p>
                </div>
              </div>

              <label className="remember-option">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                <span className="remember-copy">
                  <span className="remember-title">Lembrar neste dispositivo</span>
                  <span className="remember-help">
                    Desmarcado, a chave fica só nesta aba e some ao fechá-la. Marcado, ela é guardada no
                    armazenamento local deste navegador.
                  </span>
                </span>
              </label>
            </section>

            <section className="form-section test-section" aria-labelledby="test-heading">
              <div className="test-head">
                <div>
                  <h3 className="field-label" id="test-heading">
                    Teste de conexão
                  </h3>
                  <p className="field-help">
                    Envia uma mensagem mínima em pt-BR e confere a resposta em JSON. Usa uma requisição da sua
                    cota.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleTest}
                  disabled={testState.status === 'testing'}
                >
                  {testState.status === 'testing' ? (
                    <span className="spinner" aria-hidden="true" />
                  ) : (
                    <IconSparkles aria-hidden="true" />
                  )}
                  {testState.status === 'testing' ? 'Testando…' : 'Testar conexão'}
                </button>
              </div>

              {testState.status === 'success' && (
                <div className="test-result is-success" role="status" ref={testResultRef}>
                  <span className="test-result-icon" aria-hidden="true">
                    <IconCheck />
                  </span>
                  <div>
                    <p className="test-result-title">
                      Conexão validada em {formatLatency(testState.outcome.meta.latencyMs)}
                    </p>
                    <p className="test-result-text">“{testState.outcome.result.mensagem}”</p>
                    <p className="test-result-meta">
                      <span>{testState.outcome.meta.providerName}</span>
                      <span>{testState.outcome.meta.model}</span>
                    </p>
                  </div>
                </div>
              )}

              {testState.status === 'error' && (
                <div className="test-result is-error" role="alert" ref={testResultRef}>
                  <span className="test-result-icon" aria-hidden="true">
                    <IconAlert />
                  </span>
                  <div>
                    <p className="test-result-title">{testState.error.userMessage}</p>
                    {testState.error.hint && <p className="test-result-text">{testState.error.hint}</p>}
                    <details className="error-details">
                      <summary>Detalhes técnicos</summary>
                      <p>
                        <span className="error-code">{testState.error.code}</span>
                        {testState.error.detail ? ` — ${testState.error.detail}` : ''}
                      </p>
                    </details>
                  </div>
                </div>
              )}
            </section>
          </div>

          <footer className="settings-foot">
            {formError && (
              <p className="form-error" role="alert">
                <IconAlert aria-hidden="true" />
                <span>{formError}</span>
              </p>
            )}
            <div className="settings-foot-row">
              {current ? (
                <button type="button" className="btn btn-ghost-danger btn-sm" onClick={onRemove}>
                  <IconTrash aria-hidden="true" />
                  Remover chave
                </button>
              ) : (
                <span className="settings-foot-note">
                  {hasPendingAction ? 'Sua ação será enviada ao salvar.' : 'A chave fica só neste navegador.'}
                </span>
              )}
              <div className="settings-foot-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  {submitLabel}
                </button>
              </div>
            </div>
            {current && hasPendingAction && (
              <p className="settings-foot-note is-pending">
                Sua ação será enviada ao Mestre assim que você salvar.
              </p>
            )}
          </footer>
        </form>
      </aside>
    </div>
  );
}
