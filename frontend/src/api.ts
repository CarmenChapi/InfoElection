export type Program = {
  id: string;
  party: string;
  abbreviation: string;
  title: string;
  year?: number;
  pageCount: number;
};

export type Catalog = { programs: Program[]; analysisAvailable: boolean };
export type Mode = 'analysis' | 'excerpts';
export type AnalysisClaim = { text: string; references: Array<{ programId: string; page: number }> };
export type Comparison = {
  topic: string;
  mode: Mode;
  programs: Array<{
    program: Program;
    excerpts: Array<{ page: number; text: string; section?: string; related?: true }>;
    proposals: Array<{ page: number; text: string; evidence: string; section?: string }>;
  }>;
  analysis?: {
    summary: AnalysisClaim[];
    similarities: AnalysisClaim[];
    differences: AnalysisClaim[];
  };
};

const apiOrigin = import.meta.env.VITE_API_URL;
const connectionError = 'No se pudo conectar con InfoElection. Inténtalo de nuevo.';
const requestTimeout = 90_000;

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const callerSignal = init?.signal;
  const cancel = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) cancel();
  else callerSignal?.addEventListener('abort', cancel, { once: true });
  const timeout = window.setTimeout(() => {
    controller.abort(new Error('La consulta tardó demasiado. Inténtalo de nuevo.'));
  }, requestTimeout);

  try {
    const response = await fetch(`${apiOrigin}/api${path}`, { ...init, signal: controller.signal });
    const data = await response.json().catch(() => null);
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!response.ok || !data) {
      throw new Error(typeof data?.error === 'string' && data.error ? data.error : connectionError);
    }
    return data as T;
  } finally {
    window.clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', cancel);
  }
}

export function pdfUrl(id: string, page?: number) {
  return `${apiOrigin}/api/programs/${encodeURIComponent(id)}/pdf${page ? `#page=${page}` : ''}`;
}

export function programYear(program: Program) {
  return program.year ? `Programa de ${program.year}` : 'Año del programa sin identificar';
}

export function errorMessage(error: unknown) {
  if (!(error instanceof Error) || error instanceof TypeError) {
    return connectionError;
  }
  return error.message;
}
