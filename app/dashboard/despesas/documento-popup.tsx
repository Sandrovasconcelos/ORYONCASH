"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { tipoAnexo } from "@/lib/documentos/tipo-anexo";
import { LeitorPdf } from "./leitor-pdf";

export function DocumentoPopup({ href, titulo, children, ...props }: {
  href: string; titulo: string; children: ReactNode; className?: string;
  title?: string; "aria-label"?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [aberto, abrir] = useState(false);
  const [arquivo, mostrar] = useState<{ url: string; blob: Blob; imagem: boolean }>();
  const [erro, falhou] = useState(false);
  const [ampliado, ampliar] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    dialog.current?.showModal();
    const controller = new AbortController();
    let url = "";
    async function carregar() {
      const resposta = await fetch(href, { signal: controller.signal });
      if (!resposta.ok) throw new Error();
      const blob = await resposta.blob();
      const tipo = await tipoAnexo(blob);
      if (controller.signal.aborted) return;
      if (!tipo) throw new Error();
      const normalizado = blob.slice(0, blob.size, tipo);
      url = URL.createObjectURL(normalizado);
      mostrar({ url, blob: normalizado, imagem: tipo !== "application/pdf" });
    }
    carregar().catch(() => { if (!controller.signal.aborted) falhou(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [aberto, href]);

  return <>
    <button type="button" {...props} onClick={() => { mostrar(undefined); falhou(false); ampliar(false); abrir(true); }}>{children}</button>
    {aberto && <dialog ref={dialog} aria-label={titulo} onClose={() => { abrir(false); mostrar(undefined); }}
      onKeyDown={e => { if (e.key === "Escape") e.stopPropagation(); }}
      className="fixed inset-0 m-auto h-[90dvh] max-h-[96dvh] w-[min(96vw,960px)] overflow-hidden whitespace-normal rounded-card bg-white p-0 shadow-card open:flex open:flex-col backdrop:bg-black/60">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b p-3">
        <strong className="mr-auto">{titulo}</strong>
        {arquivo && <a className="oc-button oc-button-primary" href={arquivo.url}
          download={titulo.replace(/[^\p{L}\d]+/gu, "-") + "." + arquivo.blob.type.split("/")[1]}
          aria-label={`Baixar ${titulo}`}>
          <Download size={17} aria-hidden="true" /> Baixar
        </a>}
        {arquivo?.imagem && <button type="button" className="oc-button oc-button-soft" aria-pressed={ampliado} onClick={() => ampliar(!ampliado)}>{ampliado ? "Ajustar à tela" : "Ampliar"}</button>}
        <button type="button" className="oc-button oc-button-soft" onClick={() => dialog.current?.close()}>Fechar</button>
      </header>
      {arquivo ? arquivo.imagem
        ? <div className="min-h-0 flex-1 overflow-auto">
            {/* eslint-disable-next-line @next/next/no-img-element -- URL local temporária do anexo */}
            <img src={arquivo.url} alt={titulo} className={ampliado ? "mx-auto block h-auto w-full" : "block h-full w-full object-contain"} />
          </div>
        : <LeitorPdf blob={arquivo.blob} titulo={titulo} />
        : <p role="status" className="p-6">{erro ? "Não foi possível abrir o arquivo. Atualize a lista e tente novamente." : "Carregando documento…"}</p>}
    </dialog>}
  </>;
}
