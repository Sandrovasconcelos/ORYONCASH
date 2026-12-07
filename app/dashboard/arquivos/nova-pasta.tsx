"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActionIcon } from "../action-icon";
import { AppModal } from "../app-modal";
import { useFecharModal } from "../modal-context";
import { AREAS } from "@/lib/arquivos/tipos";
import { CLASSE_CAMPO, CLASSE_ROTULO } from "./estilos";
import { criarPastaAction, excluirPastaVaziaAction, renomearPastaVaziaAction } from "./pastas-actions";

/** Dentro do modal "Nova pasta": o nome da pasta, que nasce dentro do lugar que esta aberto. */
/** `area` null = na tela inicial: a pessoa escolhe em qual das areas a pasta nasce. */
export function NovaPastaForm({ area, pastaChave, dentroDe }: { area: string | null; pastaChave: string | null; dentroDe: string }) {
  const router = useRouter();
  const fechar = useFecharModal();
  const [nome, setNome] = useState("");
  const [areaEscolhida, setAreaEscolhida] = useState("obra");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    startTransition(async () => {
      const r = await criarPastaAction({ area: area ?? areaEscolhida, pastaChave, nome });
      if ("erro" in r) {
        setErro(r.erro);
        return;
      }
      setNome("");
      router.refresh();
      fechar?.();
    });
  }

  return (
    <form onSubmit={criar} className="flex flex-col gap-4 text-left">
      {!area && (
        <label className={CLASSE_ROTULO}>
          Em qual área?
          <select value={areaEscolhida} onChange={(e) => setAreaEscolhida(e.target.value)} className={CLASSE_CAMPO}>
            {AREAS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.rotulo}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={CLASSE_ROTULO}>
        Nome da pasta{area || pastaChave ? ` (dentro de ${dentroDe})` : ""}
        <input
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={80}
          placeholder={pastaChave ? "Ex: Registro" : "Ex: Casa 7"}
          className={CLASSE_CAMPO}
        />
      </label>
      {erro && <p className="rounded-brand-sm bg-brand-red/10 px-3 py-2 text-sm font-semibold text-brand-red">{erro}</p>}
      <button type="submit" disabled={pendente || !nome.trim()} className="oc-button oc-button-primary self-start disabled:cursor-wait disabled:opacity-70">
        {pendente ? "Criando..." : "Criar pasta"}
      </button>
    </form>
  );
}

/** Renomear / excluir uma pasta que ainda esta vazia (aparece em cima do cartao dela). */
export function AcoesDaPastaVazia({ id, nome }: { id: string; nome: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState<"renomear" | "excluir" | null>(null);
  const [novoNome, setNovoNome] = useState(nome);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  function fechar() {
    setAberto(null);
    setErro(null);
  }
  function executar(fazer: () => Promise<{ ok: true } | { erro: string }>) {
    setErro(null);
    startTransition(async () => {
      const r = await fazer();
      if ("erro" in r) {
        setErro(r.erro);
        return;
      }
      fechar();
      router.refresh();
    });
  }

  const classeBotao = "inline-flex h-8 w-8 items-center justify-center rounded-brand-sm border bg-white shadow-card";
  return (
    <>
      <div className="absolute right-2 top-2 flex gap-1">
        <button
          type="button"
          onClick={() => {
            setNovoNome(nome);
            setAberto("renomear");
          }}
          aria-label="Renomear pasta"
          title="Renomear pasta"
          className={`${classeBotao} border-brand-gray-300 text-brand-black hover:bg-brand-gray-100`}
        >
          <ActionIcon name="edit" />
        </button>
        <button
          type="button"
          onClick={() => setAberto("excluir")}
          aria-label="Excluir pasta"
          title="Excluir pasta"
          className={`${classeBotao} border-brand-red/30 text-brand-red hover:bg-brand-red hover:text-white`}
        >
          <ActionIcon name="trash" />
        </button>
      </div>

      <AppModal
        open={aberto === "renomear"}
        onClose={fechar}
        eyebrow="Arquivos"
        title="Renomear pasta"
        footer={
          <>
            <button type="button" onClick={fechar} className="oc-button oc-button-soft">
              Cancelar
            </button>
            <button
              type="button"
              disabled={pendente || !novoNome.trim()}
              onClick={() => executar(() => renomearPastaVaziaAction(id, novoNome))}
              className="oc-button oc-button-primary w-full disabled:opacity-70 sm:w-auto"
            >
              {pendente ? "Salvando..." : "Salvar"}
            </button>
          </>
        }
      >
        <label className={CLASSE_ROTULO}>
          Novo nome
          <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} maxLength={80} className={CLASSE_CAMPO} />
        </label>
        {erro && <p className="mt-3 rounded-brand-sm bg-brand-red/10 px-3 py-2 text-sm font-semibold text-brand-red">{erro}</p>}
      </AppModal>

      <AppModal
        open={aberto === "excluir"}
        onClose={fechar}
        eyebrow="Arquivos"
        title="Excluir pasta?"
        tone="danger"
        description={
          <>
            A pasta <span className="font-semibold text-brand-black">{nome}</span> está vazia e será apagada. Nenhum arquivo é afetado.
          </>
        }
        footer={
          <>
            <button type="button" onClick={fechar} className="oc-button oc-button-soft">
              Cancelar
            </button>
            <button
              type="button"
              disabled={pendente}
              onClick={() => executar(() => excluirPastaVaziaAction(id))}
              className="oc-button oc-button-primary w-full disabled:opacity-70 sm:w-auto"
            >
              {pendente ? "Excluindo..." : "Excluir"}
            </button>
          </>
        }
      >
        {erro && <p className="rounded-brand-sm bg-brand-red/10 px-3 py-2 text-sm font-semibold text-brand-red">{erro}</p>}
      </AppModal>
    </>
  );
}
