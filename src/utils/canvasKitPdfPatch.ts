import type { CanvasKit, Document, PDFMetadata } from '@rollerbird/canvaskit-wasm-pdf';

/** Embind PDF tag node */
interface PdfTagNode {
  setNodeId(id: number): void;
  setTypeString(type: string): void;
  setAlt(alt: string): void;
  setLang(lang: string): void;
  appendChild(child: PdfTagNode): void;
}

interface PdfTagDesc {
  id?: number;
  type?: string;
  alt?: string;
  language?: string;
  children?: PdfTagDesc[];
}

type CanvasKitPdfApi = CanvasKit & {
  _PDFTagNode?: { Make: () => PdfTagNode };
  _MakePDFDocument?: (meta: Record<string, unknown>) => Document;
  __pdfMakeDocPatched?: boolean;
};

function buildTagNode(api: CanvasKitPdfApi, desc: PdfTagDesc): PdfTagNode {
  const factory = api._PDFTagNode;
  if (!factory?.Make) {
    throw new Error(
      'CanvasKit PDF: _PDFTagNode недоступен. Проверьте загрузку @rollerbird/canvaskit-wasm-pdf.',
    );
  }
  const node = factory.Make();
  node.setNodeId(desc.id ?? 1);
  node.setTypeString(desc.type ?? 'Document');
  node.setAlt(desc.alt ?? '');
  node.setLang(desc.language ?? '');
  for (const child of desc.children ?? []) {
    node.appendChild(buildTagNode(api, child));
  }
  return node;
}

/** Нормализует metadata и гарантирует _rootTag (обязателен для WASM). */
export function normalizePdfMetadata(
  ck: CanvasKit,
  metadata?: PDFMetadata,
): Record<string, unknown> {
  const api = ck as CanvasKitPdfApi;
  const g: Record<string, unknown> = { ...(metadata ?? {}) };
  const title = (g.title as string) ?? '';

  g.title = title;
  g.author = (g.author as string) ?? '';
  g.subject = (g.subject as string) ?? '';
  g.keywords = (g.keywords as string) ?? '';
  g.creator = (g.creator as string) ?? '';
  g.producer = (g.producer as string) ?? '';
  g.language = (g.language as string) ?? '';
  g.rasterDPI = (g.rasterDPI as number) ?? 72;
  g.PDFA = !!g.PDFA;
  g.compressionLevel = g.compressionLevel ?? ck.PDFCompressionLevel.Default;

  if (!g._rootTag) {
    const rootDesc = (g.rootTag as PdfTagDesc | undefined) ?? {
      type: 'Document',
      id: 1,
      alt: title,
    };
    g._rootTag = buildTagNode(api, rootDesc);
  }

  return g;
}

/**
 * Патчит _MakePDFDocument на нижнем уровне — перехватывает и штатную обёртку
 * MakePDFDocument из canvaskit-pdf.js (chunk), которая не всегда ставит _rootTag.
 */
export function patchMakePDFDocument(ck: CanvasKit): void {
  const api = ck as CanvasKitPdfApi;
  if (api.__pdfMakeDocPatched) return;

  const rawMakeDoc = api._MakePDFDocument;
  if (typeof rawMakeDoc !== 'function') {
    throw new Error('CanvasKit PDF: _MakePDFDocument недоступен');
  }

  api._MakePDFDocument = (metadata: Record<string, unknown>): Document => {
    const g = normalizePdfMetadata(ck, metadata as PDFMetadata);
    return rawMakeDoc.call(api, g);
  };

  api.__pdfMakeDocPatched = true;
}

/** Создание PDF напрямую через _MakePDFDocument (минуя битую обёртку). */
export function createPdfDocumentDirect(ck: CanvasKit, metadata: PDFMetadata): Document {
  patchMakePDFDocument(ck);
  const api = ck as CanvasKitPdfApi;
  const makeDoc = api._MakePDFDocument;
  if (typeof makeDoc !== 'function') {
    throw new Error('CanvasKit PDF: _MakePDFDocument недоступен после патча');
  }
  return makeDoc(normalizePdfMetadata(ck, metadata));
}
