import { cleanResumeText, resumeFirstName } from '@cleartech/shared';

/** Biggest file we open. A normal resume PDF is much smaller. */
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;

export class ResumeReadError extends Error {}

/** Reads the resume in the browser. Only the cleaned text is sent; the file never leaves. */
export async function readResume(file: File): Promise<{ text: string; firstName: string | null }> {
  if (file.size > RESUME_MAX_BYTES)
    throw new ResumeReadError('That file is too big. Use a PDF under 5 MB.');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isText = file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name);
  if (!isPdf && !isText) throw new ResumeReadError('Choose a PDF or a plain text file.');

  let raw: string;
  try {
    raw = isPdf ? await pdfText(file) : await file.text();
  } catch {
    throw new ResumeReadError("We couldn't open that file. Try saving it as a PDF again.");
  }
  const text = cleanResumeText(raw);
  // kept in the browser only, for the greeting
  const firstName = resumeFirstName(raw);
  if (text.length < 80)
    throw new ResumeReadError(
      "We couldn't find enough text in that file. If it's a scan or a picture, export it as a text PDF.",
    );
  return { text, firstName };
}

// pdf.js is big, so load it only when needed
async function pdfText(file: File): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = '';
        } else if (item.str && !item.str.endsWith(' ')) line += ' ';
      }
      if (line) lines.push(line);
      pages.push(lines.join('\n'));
    }
    return pages.join('\n');
  } finally {
    await task.destroy();
  }
}
