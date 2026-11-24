import { PDFParse } from 'pdf-parse';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const maxFileSize = 20 * 1024 * 1024;

export async function extractPdf(buffer) {
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new ApiError(415, 'El archivo debe ser un PDF válido.');
  }

  const parser = new PDFParse({ data: new Uint8Array(buffer), isEvalSupported: false });
  try {
    const { total } = await parser.getInfo();
    if (total > 400) throw new ApiError(422, 'El PDF puede tener hasta 400 páginas.');

    const { pages } = await parser.getText();
    const textByPage = pages.map(({ num, text }) => ({
      page: num,
      text: text.normalize('NFC')
        .replace(/\u00ad/g, '')
        .replace(/\p{L}-\r?\n[ \t]*\p{Ll}/gu, (match) => match.replace(/-\s+/, ''))
        .replace(/\s+/g, ' ')
        .trim(),
    }));

    if (!textByPage.some(({ text }) => /\p{L}{2}/u.test(text))) {
      throw new ApiError(422, 'El PDF necesita texto seleccionable. Aplica OCR si es un escaneo.');
    }

    return { pageCount: total, pages: textByPage };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, 'No se pudo leer el PDF. Comprueba si está protegido o dañado.');
  } finally {
    await parser.destroy().catch(() => {});
  }
}
