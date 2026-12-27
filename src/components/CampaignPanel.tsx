import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { importarSave } from '../game/saveStore';
import type { CampaignSave } from '../game/schema';
import { useDialogBehavior } from '../hooks/useDialogBehavior';
import type { SaveIndicatorState } from './TopBar';
import { IconAlert, IconArchive, IconCheck, IconDownload, IconUpload, IconX } from './Icons';

interface CampaignPanelProps {
  save: CampaignSave | null;
  saveIndicator: SaveIndicatorState;
  startView?: 'menu' | 'confirm-new';
  onClose: () => void;
  onExport: () => boolean;
  onImport: (save: CampaignSave) => void;
  onNewCampaign: () => void;
}

type CampaignView = 'menu' | 'confirm-new' | 'preview-import';

function formatarDataHora(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) {
    return 'Data desconhecida';
  }
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function estadoDoSave(saveIndicator: SaveIndicatorState): string {
  switch (saveIndicator.status) {
    case 'idle':
      return 'Ainda sem registro de salvamento nesta sessão.';
    case 'saving':
      return 'Salvando…';
    case 'saved':
      return `Salvo às ${formatarDataHora(saveIndicator.salvoEm)}`;
    case 'error':
      return `Não foi possível salvar: ${saveIndicator.mensagem}`;
  }
}

function lerArquivoTexto(arquivo: File): Promise<string> {
  if (typeof arquivo.text === 'function') {
    return arquivo.text();
  }
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result ?? ''));
    leitor.onerror = () => reject(leitor.error ?? new Error('Falha ao ler o arquivo.'));
    leitor.readAsText(arquivo);
  });
}

function ResumoCampanha({ save }: { save: CampaignSave }) {
  const mundo = save.conteudo.conteudo.mundo;
  const aventura = save.conteudo.conteudo.aventura;
  return (
    <dl className="campaign-summary">
      <div>
        <dt>Personagem</dt>
        <dd>{save.estado.personagem.nome}</dd>
      </div>
      <div>
        <dt>Mundo</dt>
        <dd>{mundo.manifesto.titulo}</dd>
      </div>
      <div>
        <dt>Aventura</dt>
        <dd>{aventura.titulo}</dd>
      </div>
      <div>
        <dt>Atualizada em</dt>
        <dd>{formatarDataHora(save.atualizadaEm)}</dd>
      </div>
    </dl>
  );
}

export function CampaignPanel({
  save,
  saveIndicator,
  startView = 'menu',
  onClose,
  onExport,
  onImport,
  onNewCampaign,
}: CampaignPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<CampaignView>(
    startView === 'confirm-new' ? 'confirm-new' : 'menu',
  );
  const [candidate, setCandidate] = useState<CampaignSave | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lendoArquivo, setLendoArquivo] = useState(false);

  useDialogBehavior(true, panelRef, onClose);

  useEffect(() => {
    const target = panelRef.current?.querySelector<HTMLElement>('[data-view-autofocus]');
    target?.focus({ preventScroll: true });
  }, [view]);

  function handleExportar() {
    setImportError(null);
    setFeedback(
      onExport()
        ? 'Backup exportado. O arquivo não inclui sua chave de IA nem configurações do app.'
        : 'Não foi possível gerar o backup agora.',
    );
  }

  async function handleArquivo(event: ChangeEvent<HTMLInputElement>) {
    const arquivo = event.target.files?.[0];
    event.target.value = '';
    if (!arquivo) {
      return;
    }
    setImportError(null);
    setFeedback(null);
    setLendoArquivo(true);
    try {
      const texto = await lerArquivoTexto(arquivo);
      const resultado = importarSave(texto, { tamanhoBytes: arquivo.size });
      if (resultado.status === 'ok') {
        setCandidate(resultado.save);
        setView('preview-import');
      } else {
        setCandidate(null);
        setImportError(resultado.mensagem);
      }
    } catch {
      setCandidate(null);
      setImportError(
        'Não foi possível ler o arquivo escolhido. Verifique se é um backup .json exportado pelo Vigília.',
      );
    } finally {
      setLendoArquivo(false);
    }
  }

  function voltarAoMenu() {
    setCandidate(null);
    setImportError(null);
    setFeedback(null);
    setView('menu');
  }

  function cancelarNovaCampanha() {
    if (startView === 'confirm-new') {
      onClose();
      return;
    }
    setFeedback(null);
    setView('menu');
  }

  return (
    <div className="modal-root">
      <div className="modal-scrim" aria-hidden="true" onMouseDown={onClose} />
      <aside
        className="settings-panel campaign-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-title"
        aria-describedby="campaign-intro"
        ref={panelRef}
        tabIndex={-1}
      >
        <header className="settings-head">
          <div>
            <p className="settings-kicker">Sua campanha</p>
            <h2 className="settings-title" id="campaign-title">
              Campanha e backups
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Fechar campanha e backups"
          >
            <IconX aria-hidden="true" />
          </button>
        </header>

        <div className="settings-scroll campaign-scroll">
          <p className="settings-intro" id="campaign-intro">
            A campanha fica salva só neste navegador. Exportar um backup gera um arquivo JSON com o
            snapshot de conteúdo, o estado e a crônica; sua chave de IA nunca entra no arquivo.
          </p>

          {view === 'menu' && (
            <>
              {feedback && (
                <p className="campaign-feedback" role="status">
                  <IconCheck aria-hidden="true" />
                  <span>{feedback}</span>
                </p>
              )}

              {importError && (
                <div className="campaign-error" role="alert">
                  <IconAlert aria-hidden="true" />
                  <span>{importError}</span>
                </div>
              )}

              {save ? (
                <>
                  <section className="form-section" aria-labelledby="campaign-current-title">
                    <h3 className="campaign-section-title" id="campaign-current-title">
                      Campanha ativa
                    </h3>
                    <ResumoCampanha save={save} />
                    <p className="field-help campaign-save-state">{estadoDoSave(saveIndicator)}</p>
                    <div className="campaign-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={handleExportar}
                        data-view-autofocus="true"
                      >
                        <IconDownload aria-hidden="true" />
                        Exportar backup
                      </button>
                    </div>
                  </section>

                  <section className="form-section" aria-labelledby="campaign-import-title">
                    <h3 className="campaign-section-title" id="campaign-import-title">
                      Importar backup
                    </h3>
                    <p className="field-help">
                      Escolha um arquivo .json exportado pelo Vigília. Você verá um resumo antes de
                      substituir a campanha ativa.
                    </p>
                    <label className="campaign-file">
                      <IconUpload aria-hidden="true" />
                      <span>{lendoArquivo ? 'Lendo arquivo…' : 'Escolher arquivo de backup'}</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="campaign-file-input"
                        aria-label="Escolher arquivo de backup"
                        onChange={handleArquivo}
                        disabled={lendoArquivo}
                      />
                    </label>
                  </section>

                  <section className="form-section" aria-labelledby="campaign-new-title">
                    <h3 className="campaign-section-title" id="campaign-new-title">
                      Nova campanha
                    </h3>
                    <p className="field-help">
                      Comece outro personagem. A campanha atual só será substituída depois de uma
                      confirmação, e sua chave de IA é mantida.
                    </p>
                    <div className="campaign-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          setFeedback(null);
                          setImportError(null);
                          setView('confirm-new');
                        }}
                      >
                        <IconArchive aria-hidden="true" />
                        Nova campanha
                      </button>
                    </div>
                  </section>
                </>
              ) : (
                <section className="form-section" aria-labelledby="campaign-import-title">
                  <h3 className="campaign-section-title" id="campaign-import-title">
                    Importar backup
                  </h3>
                  <p className="field-help">
                    Nenhuma campanha ativa neste navegador. Escolha um arquivo .json exportado pelo
                    Vigília para abrir uma campanha.
                  </p>
                  <label className="campaign-file">
                    <IconUpload aria-hidden="true" />
                    <span>{lendoArquivo ? 'Lendo arquivo…' : 'Escolher arquivo de backup'}</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="campaign-file-input"
                      aria-label="Escolher arquivo de backup"
                      onChange={handleArquivo}
                      disabled={lendoArquivo}
                      data-view-autofocus="true"
                    />
                  </label>
                </section>
              )}
            </>
          )}

          {view === 'preview-import' && candidate && (
            <section className="form-section" aria-labelledby="campaign-preview-title">
              <h3 className="campaign-section-title" id="campaign-preview-title">
                Confirmar importação
              </h3>
              <p className="campaign-warning">
                {save
                  ? 'Importar este backup substitui a campanha ativa neste navegador.'
                  : 'Este backup será aberto como a campanha ativa neste navegador.'}{' '}
                A campanha importada usa o snapshot e o ruleset gravados no arquivo.
              </p>
              <ResumoCampanha save={candidate} />
              <div className="campaign-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onImport(candidate)}
                >
                  {save ? 'Substituir campanha' : 'Abrir campanha importada'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={voltarAoMenu}
                  data-view-autofocus="true"
                >
                  Cancelar
                </button>
              </div>
            </section>
          )}

          {view === 'confirm-new' && (
            <section className="form-section" aria-labelledby="campaign-confirm-title">
              <h3 className="campaign-section-title" id="campaign-confirm-title">
                Iniciar nova campanha
              </h3>

              {feedback && (
                <p className="campaign-feedback" role="status">
                  <IconCheck aria-hidden="true" />
                  <span>{feedback}</span>
                </p>
              )}

              <p className="campaign-warning">
                Iniciar uma nova campanha substitui a campanha salva
                {save ? ` de ${save.estado.personagem.nome}` : ''} neste navegador. O personagem, a
                crônica e as relações atuais serão descartados. Sua chave de IA é mantida.
              </p>
              <p className="field-help">
                Se quiser guardar a campanha atual, exporte um backup antes de confirmar.
              </p>
              <div className="campaign-actions">
                {save && (
                  <button type="button" className="btn btn-secondary" onClick={handleExportar}>
                    <IconDownload aria-hidden="true" />
                    Exportar backup antes
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={onNewCampaign}>
                  Iniciar nova campanha
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={cancelarNovaCampanha}
                  data-view-autofocus="true"
                >
                  Cancelar
                </button>
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
