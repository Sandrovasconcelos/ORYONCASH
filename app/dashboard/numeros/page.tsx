import { createClient } from "@/lib/supabase/server";
import {
  createNumeroAction,
  deleteNumeroAction,
  toggleNumeroAtivoAction,
  updateNumeroAction,
  updateNumeroObrasAction,
} from "../actions";
import { ActionIcon } from "../action-icon";
import { CadastroModal } from "../cadastro-modal";
import { NumeroActionButton } from "./numero-action-button";
import { SubmitButton } from "../submit-button";

export const dynamic = "force-dynamic";

export default async function NumerosPage() {
  const supabase = await createClient();
  const { data: usuarios } = await supabase
    .from("usuarios_whatsapp")
    .select("telefone, nome, ativo, limitar_obras, created_at")
    .order("created_at", { ascending: false });

  const [{ data: obras }, { data: permissoes }] = await Promise.all([
    supabase.from("obras").select("id, nome").eq("status", "ativa").is("deleted_at", null).order("nome"),
    supabase.from("usuarios_whatsapp_obras").select("telefone, obra_id"),
  ]);

  const lista = usuarios ?? [];
  const obrasDisponiveis = obras ?? [];
  const obrasPorUsuario = new Map<string, Set<string>>();
  for (const permissao of permissoes ?? []) {
    const atuais = obrasPorUsuario.get(permissao.telefone) ?? new Set<string>();
    atuais.add(permissao.obra_id);
    obrasPorUsuario.set(permissao.telefone, atuais);
  }
  const ativos = lista.filter((u) => u.ativo).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-black">Acessos WhatsApp</p>
          <p className="mt-1 text-xs text-brand-gray-500">
            Controle quem pode conversar com o bot e registrar lançamentos pelo WhatsApp.
          </p>
        </div>
        <CadastroModal
          titulo="Autorizar novo número"
          descricao="WhatsApp: telefone com DDI e DDD (5598988219864). Telegram: o ID que o bot mostra no /start (tg_123456789)."
          botao="+ Autorizar número"
          variante="primario"
        >
          <form action={createNumeroAction} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm text-brand-gray-700">
              Nome
              <input
                name="nome"
                required
                placeholder="Ex: João Pedreiro"
                className="oc-input"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-brand-gray-700">
              Telefone
              <input
                name="telefone"
                required
                inputMode="numeric"
                placeholder="5598988219864 ou tg_123456789"
                className="oc-input"
              />
            </label>
            <SubmitButton className="oc-button oc-button-primary">
              Autorizar acesso
            </SubmitButton>
          </form>
        </CadastroModal>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <ResumoCard label="Números cadastrados" valor={String(lista.length)} />
        <ResumoCard label="Ativos" valor={String(ativos)} destaque />
        <ResumoCard label="Inativos" valor={String(lista.length - ativos)} />
      </div>

      <section className="oc-table-wrap">
        <div className="oc-section-header">
          <p className="text-sm font-semibold text-brand-black">Tabela de acessos</p>
          <p className="mt-1 text-xs text-brand-gray-500">
            Escolha quais obras cada usuário pode consultar pelo WhatsApp. A regra também vale para buscas pelo nome.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="oc-table min-w-[920px]">
            <thead>
              <tr>
                <th>Usuário</th>
                <th>Telefone</th>
                <th>Status</th>
                <th>Obras no WhatsApp</th>
                <th>Cadastrado</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((u) => (
                <tr key={u.telefone}>
                  <td data-th="Usuário">
                    <p className="font-semibold text-brand-black">{u.nome}</p>
                    <p className="mt-1 text-xs text-brand-gray-500">Acesso ao módulo central</p>
                  </td>
                  <td data-th="Telefone" className="font-medium text-brand-gray-700">{u.telefone}</td>
                  <td data-th="Status">
                    <span
                      className={
                        u.ativo
                          ? "inline-flex rounded-full bg-status-success/15 px-3 py-1 text-xs font-bold text-status-success"
                          : "inline-flex rounded-full bg-brand-gray-100 px-3 py-1 text-xs font-bold text-brand-gray-500"
                      }
                    >
                      {u.ativo ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td data-th="Obras no WhatsApp">
                    <p className="font-medium text-brand-gray-700">
                      {u.limitar_obras
                        ? `${obrasPorUsuario.get(u.telefone)?.size ?? 0} selecionada(s)`
                        : "Todas as obras"}
                    </p>
                  </td>
                  <td data-th="Cadastrado" className="text-brand-gray-500">
                    {new Date(u.created_at).toLocaleDateString("pt-BR")}
                  </td>
                  <td className="oc-td-acoes">
                    <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                      <CadastroModal
                        titulo={`Obras permitidas · ${u.nome}`}
                        descricao="Defina se este usuário pode consultar todas as obras ou somente as selecionadas. Se limitar sem marcar nenhuma, nenhuma obra aparecerá para ele."
                        botao="Obras"
                        variante="secundario"
                      >
                        <form action={updateNumeroObrasAction} className="flex flex-col gap-4">
                          <input type="hidden" name="telefone" value={u.telefone} />
                          <label className="flex flex-col gap-1 text-sm text-brand-gray-700">
                            Acesso a obras
                            <select name="modo" defaultValue={u.limitar_obras ? "selecionadas" : "todas"} className="oc-input">
                              <option value="todas">Todas as obras</option>
                              <option value="selecionadas">Somente obras selecionadas</option>
                            </select>
                          </label>
                          <div className="max-h-64 overflow-y-auto rounded-lg border border-brand-gray-200 p-3">
                            {obrasDisponiveis.map((obra) => (
                              <label key={obra.id} className="flex cursor-pointer items-center gap-2 border-b border-brand-gray-100 py-2 text-sm last:border-0">
                                <input
                                  type="checkbox"
                                  name="obraIds"
                                  value={obra.id}
                                  defaultChecked={obrasPorUsuario.get(u.telefone)?.has(obra.id) ?? false}
                                />
                                <span>{obra.nome}</span>
                              </label>
                            ))}
                            {obrasDisponiveis.length === 0 && <p className="text-sm text-brand-gray-500">Nenhuma obra ativa disponível.</p>}
                          </div>
                          <SubmitButton className="oc-button oc-button-primary">Salvar obras permitidas</SubmitButton>
                        </form>
                      </CadastroModal>
                      <CadastroModal
                        titulo="Editar número"
                        descricao="O telefone não pode ser alterado - para trocar o número, remova e autorize um novo."
                        botao="Editar"
                        icone={<ActionIcon name="edit" />}
                        variante="icone"
                      >
                        <form action={updateNumeroAction} className="flex flex-col gap-4">
                          <input type="hidden" name="telefone" value={u.telefone} />
                          <label className="flex flex-col gap-1 text-sm text-brand-gray-700">
                            Nome
                            <input
                              name="nome"
                              defaultValue={u.nome}
                              required
                              className="oc-input"
                            />
                          </label>
                          <SubmitButton className="oc-button oc-button-primary">
                            Salvar edição
                          </SubmitButton>
                        </form>
                      </CadastroModal>
                      <NumeroActionButton
                        telefone={u.telefone}
                        ativo={u.ativo}
                        tipo="toggle"
                        action={toggleNumeroAtivoAction}
                      />
                      <NumeroActionButton
                        telefone={u.telefone}
                        tipo="delete"
                        action={deleteNumeroAction}
                      />
                    </div>
                  </td>
                </tr>
              ))}

              {lista.length === 0 && (
                <tr>
                  <td colSpan={6} className="oc-empty">
                    Nenhum número autorizado ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ResumoCard({
  label,
  valor,
  destaque,
}: {
  label: string;
  valor: string;
  destaque?: boolean;
}) {
  return (
    <div className="rounded-card border border-brand-gray-300/60 bg-white p-4 shadow-card">
      <p className="text-xs font-semibold text-brand-gray-500">{label}</p>
      <p
        className={
          destaque
            ? "mt-1 font-display text-xl font-bold text-brand-red"
            : "mt-1 font-display text-xl font-bold text-brand-black"
        }
      >
        {valor}
      </p>
    </div>
  );
}
