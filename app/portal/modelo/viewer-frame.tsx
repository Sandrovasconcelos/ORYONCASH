"use client";

import { useEffect, useRef, useState } from "react";
import { enviarArquivoParaBiblioteca } from "@/app/dashboard/arquivos/enviar-cliente";

const extensoesModelo = /\.(ifc|oryon|glb|gltf|obj|stl|stla|stlb|ply|fbx|dwg|nwf|nwd|nwc|rvt|skp)$/i;

export default function ViewerFrame({ src, obraId, podeEnviar }: { src: string; obraId: string; podeEnviar: boolean }) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!podeEnviar) return;
    const receber = async (evento: MessageEvent) => {
      if (evento.origin !== window.location.origin || evento.source !== iframe.current?.contentWindow) return;
      const dados = evento.data;
      if (dados?.tipo !== "oryon:enviar-modelos" || dados.obra !== obraId || !Array.isArray(dados.arquivos)) return;
      const arquivos = (dados.arquivos as unknown[]).filter((arquivo): arquivo is File => {
        if (!arquivo || typeof arquivo !== "object") return false;
        const file = arquivo as Partial<File>;
        return typeof file.name === "string" && typeof file.size === "number" && typeof file.slice === "function" && extensoesModelo.test(file.name);
      });
      if (!arquivos.length) {
        setStatus("Selecione arquivos IFC ou modelos compatíveis (ORYON, GLB, GLTF, OBJ, STL ou PLY).");
        return;
      }
      setStatus(`Enviando ${arquivos.length} ${arquivos.length === 1 ? "modelo" : "modelos"} para a biblioteca da obra…`);
      for (let i = 0; i < arquivos.length; i++) {
        const arquivo = arquivos[i];
        setStatus(`Enviando ${i + 1}/${arquivos.length}: ${arquivo.name}`);
        const resultado = await enviarArquivoParaBiblioteca(arquivo, { area: "obra", obraId, pasta: "", tipo: "Projetos" }, {}, percentual => {
          setStatus(`Enviando ${i + 1}/${arquivos.length}: ${arquivo.name} · ${percentual}%`);
        });
        if ("erro" in resultado) {
          setStatus(`Não foi possível enviar ${arquivo.name}: ${resultado.erro}`);
          return;
        }
      }
      setStatus("Modelos salvos na biblioteca da obra. Atualizando os projetos disponíveis…");
      iframe.current?.contentWindow?.location.reload();
      window.setTimeout(() => setStatus("Modelos adicionados à biblioteca. Abra “Adicionar ao federado” no painel de projetos para incluí-los na visualização."), 1500);
    };
    window.addEventListener("message", receber);
    return () => window.removeEventListener("message", receber);
  }, [obraId, podeEnviar]);

  return <div className="flex h-[calc(100vh-56px)] min-h-0 flex-col">
    {status && <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-sky-50 px-4 py-2 text-sm text-slate-700" role="status"><span>{status}</span><button className="shrink-0 underline" onClick={() => setStatus("")}>Fechar</button></div>}
    <iframe ref={iframe} title="Visualizador de projetos da obra" src={src} className="min-h-0 w-full flex-1 border-0" allowFullScreen />
  </div>;
}
