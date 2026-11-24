import { FileUp, LoaderCircle, Upload, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { errorMessage, request } from './api';
import type { Program } from './api';

export function UploadDialog({ dialog, onAdded }: {
  dialog: RefObject<HTMLDialogElement | null>;
  onAdded: (program: Program) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get('pdf');
    if (file instanceof File && file.size > 20 * 1024 * 1024) {
      setError('El PDF supera los 20 MB.');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const { program } = await request<{ program: Program }>('/programs', { method: 'POST', body });
      form.reset();
      dialog.current?.close();
      onAdded(program);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="upload-title" className="upload-dialog"
      onCancel={(event) => { if (busy) event.preventDefault(); }}
      onClose={() => { setError(''); setFileName(''); dialog.current?.querySelector('form')?.reset(); }}>
      <div className="flex justify-between gap-6">
        <div>
          <h2 id="upload-title" className="section-title">Subir programa</h2>
          <p className="muted mt-2">Añade un PDF con texto seleccionable al catálogo compartido.</p>
        </div>
        <button className="icon-button shrink-0" type="button" aria-label="Cerrar" disabled={busy}
          onClick={() => dialog.current?.close()}><X size={22} /></button>
      </div>
      <form onSubmit={submit} className="mt-6">
        <fieldset disabled={busy} className="grid gap-4">
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <label className="field-label">Partido<input className="input mt-2" name="party" maxLength={100} required /></label>
            <label className="field-label">Siglas<input className="input mt-2" name="abbreviation" maxLength={12} required /></label>
          </div>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <label className="field-label">Título del programa<input className="input mt-2" name="title" maxLength={140} required /></label>
            <label className="field-label">Año del programa
              <input className="input mt-2" name="year" inputMode="numeric" pattern="[1-9][0-9]{3}" maxLength={4} required />
            </label>
          </div>
          <label className="file-field">
            <FileUp size={24} aria-hidden="true" />
            <span>{fileName || 'Selecciona un PDF'}</span>
            <small>Hasta 20 MB y 400 páginas</small>
            <input name="pdf" type="file" accept="application/pdf,.pdf" aria-label="Archivo PDF" required
              onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name || '')} />
          </label>
          {error && <p className="notice notice-error" role="alert">{error}</p>}
          <button className="button button-primary justify-self-end" type="submit">
            {busy ? <LoaderCircle size={18} className="animate-spin" /> : <Upload size={18} />}
            {busy ? 'Procesando PDF…' : 'Subir programa'}
          </button>
        </fieldset>
      </form>
    </dialog>
  );
}
