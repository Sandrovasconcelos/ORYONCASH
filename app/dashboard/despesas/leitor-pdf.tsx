"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { version } from "pdfjs-dist/package.json";

const base = `/leitor-pdf/${version}/`;
const modulo = base + "pdf.min.mjs";

export function LeitorPdf({ blob, url, titulo }: { blob: Blob; url: string; titulo: string }) {
  const [doc, definirDoc] = useState<PDFDocumentProxy>();
  const [pagina, mudarPagina] = useState(1);
  const [ampliado, ampliar] = useState(false);
  const [erro, falhar] = useState(false);
  const [largura, medir] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let ativo = true;
    let tarefa: PDFDocumentLoadingTask | undefined;
    async function carregar() {
      const [pdfjs, data] = await Promise.all([
        import(/* webpackIgnore: true */ /* turbopackIgnore: true */ modulo) as Promise<typeof import("pdfjs-dist")>,
        blob.arrayBuffer(),
      ]);
      if (!ativo) return;
      pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
      const raiz = new URL(base, location.href).href;
      tarefa = pdfjs.getDocument({ data, cMapUrl: raiz + "cmaps/", standardFontDataUrl: raiz + "standard_fonts/", wasmUrl: raiz + "wasm/", iccUrl: raiz + "iccs/" });
      const documento = await tarefa.promise;
      if (ativo) definirDoc(documento);
    }
    carregar().catch(() => { if (ativo) falhar(true); });
    return () => { ativo = false; void tarefa?.destroy(); };
  }, [blob]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const observador = new ResizeObserver(() => medir(el.clientWidth));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    const canvas = tela.current;
    if (!doc || !canvas || !largura) return;
    let ativo = true;
    let render: RenderTask | undefined;
    doc.getPage(pagina).then(async p => {
      if (!ativo) return;
      const natural = p.getViewport({ scale: 1 });
      const w = largura * (ampliado ? 1.6 : 1);
      const h = w * natural.height / natural.width;
      const densidade = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(w, h), Math.sqrt(6_000_000 / (w * h)));
      const viewport = p.getViewport({ scale: w / natural.width * densidade });
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      render = p.render({ canvas, viewport });
      await render.promise;
    }).catch(() => { if (ativo) falhar(true); });
    return () => { ativo = false; render?.cancel(); };
  }, [doc, pagina, largura, ampliado]);

  return <>
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
      {doc && !erro && <>
        {doc.numPages > 1 && <button className="oc-button oc-button-soft" type="button" disabled={pagina === 1} onClick={() => mudarPagina(pagina - 1)}>Anterior</button>}
        <span aria-live="polite">Página {pagina} de {doc.numPages}</span>
        {doc.numPages > 1 && <button className="oc-button oc-button-soft" type="button" disabled={pagina === doc.numPages} onClick={() => mudarPagina(pagina + 1)}>Próxima</button>}
        <button className="oc-button oc-button-soft" type="button" aria-pressed={ampliado} onClick={() => ampliar(!ampliado)}>{ampliado ? "Ajustar à tela" : "Ampliar"}</button>
      </>}
      <a className="oc-button oc-button-soft" href={url} download={titulo + ".pdf"}>Baixar PDF</a>
    </div>
    <div ref={area} className="min-h-0 flex-1 overflow-auto bg-brand-gray-100">
      {erro ? <p role="alert" className="p-4">Não foi possível exibir este PDF. Use “Baixar PDF” para abrir o original.</p>
        : doc ? <canvas key={pagina} ref={tela} role="img" aria-label={`${titulo}, página ${pagina}`} className="block" style={{ maxWidth: "none" }} />
        : <p role="status" className="p-4">Preparando PDF…</p>}
    </div>
  </>;
}
