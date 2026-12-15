"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useRef } from "react";
import { ArrowLeftRight, CalendarDays, CalendarRange, CircleCheck, ClipboardList, FileText, Folder, HardHat, History, House, Landmark, Layers, LayoutDashboard, LogOut, Menu, Package, Settings, Smartphone, Tags, Trash2, Truck, Wallet, X } from "lucide-react";
import { signOutAction } from "./actions";

const grupos = [
  ["", [["", "Visão geral", LayoutDashboard]]],
  ["Financeiro", [
    ["despesas", "Lançamentos", ArrowLeftRight],
    ["contas-a-pagar", "Contas a pagar", FileText],
    ["vendas", "Vendas e recebimentos", Wallet],
    ["conciliacao", "Conciliação", CircleCheck],
    ["contas", "Contas bancárias", Landmark],
    ["despesas/calendario", "Calendário de gastos", CalendarDays],
    ["fechamento", "Fechamento de caixa", ClipboardList],
  ]],
  ["Obras", [
    ["obras", "Obras", HardHat],
    ["execucao", "Execução", Layers],
    ["cronograma", "Cronograma", CalendarRange],
    ["arquivos", "Arquivos", Folder],
  ]],
  ["Cadastros", [
    ["categorias", "Categorias", Tags],
    ["materiais", "Materiais", Package],
    ["fornecedores", "Fornecedores", Truck],
  ]],
  ["Sistema", [
    ["atividades", "Atividades", History],
    ["lixeira", "Lixeira", Trash2],
    ["numeros", "Acessos WhatsApp", Smartphone],
    ["configuracoes", "Configurações", Settings],
  ]],
] as const;

const atalhos = [["", "Início", House], ["despesas", "Lançamentos", ArrowLeftRight], ["conciliacao", "Conciliação", CircleCheck], ["obras", "Obras", HardHat]] as const;

function Marca({ mini = false }) {
  return <Link href="/dashboard" prefetch={false} aria-label="Oryon Cash" className="flex items-center justify-center gap-2">
    <Image src="/oryoncash-simbolo-oficial.png" alt="" width={33} height={31} priority />
    {!mini && <Image src="/oryoncash-wordmark-oficial.png" alt="OryonCash" width={142} height={13} priority />}
  </Link>;
}

export function Sidebar({ mini, usuario }: { mini: boolean; usuario: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const menu = useRef<HTMLDialogElement>(null);
  const path = pathname.replace(/^\/dashboard\/?/, "");
  const ativo = path.startsWith("despesas/calendario") ? "despesas/calendario" : path.split("/")[0];

  function links(compacto: boolean) {
    return <nav aria-label="Navegação principal" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 [scrollbar-width:thin]">
      {grupos.map(([titulo, itens]) => <div key={titulo}>
        {titulo && (compacto ? <hr className="my-3 border-white/10"/> :
          <p className="mb-1 mt-5 px-3 text-[11px] font-semibold uppercase tracking-widest text-gray-400">{titulo}</p>)}
        {itens.map(([slug,label,Icon]) => {
          const href = slug ? "/dashboard/" + slug : "/dashboard";
          return <Link key={slug} href={href} prefetch={false}
            onPointerEnter={e => { if (e.pointerType === "mouse" && pathname !== href) router.prefetch(href); }}
            onClick={() => menu.current?.close()}
            title={label} aria-label={label} aria-current={ativo === slug ? "page" : undefined}
            className={"flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-200 hover:bg-white/10 aria-[current=page]:bg-white/15 aria-[current=page]:font-semibold aria-[current=page]:text-white aria-[current=page]:shadow-[inset_4px_0_0_#e11b22] " + (compacto ? "justify-center" : "")}>
            <Icon size={19} className="shrink-0" />{!compacto && label}
          </Link>;
        })}
      </div>)}
    </nav>;
  }
  function sair(compacto: boolean) {
    return <form action={signOutAction} className="flex items-center gap-2 border-t border-white/10 px-3 py-2">
      {!compacto && <span className="flex-1 truncate text-sm" title={usuario}>{usuario}</span>}
      <button type="submit" aria-label="Encerrar sessão" title="Encerrar sessão" className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/10"><LogOut size={18}/></button>
    </form>;
  }
  return <>
    <aside className={"sticky top-0 hidden h-dvh flex-col bg-[#17191d] text-white lg:flex " + (mini ? "w-[68px]" : "w-[232px]")}>
      <div className="mb-3 flex h-16 shrink-0 items-center justify-center border-b border-white/10"><Marca mini={mini}/></div>
      {links(mini)}{sair(mini)}
    </aside>
    <div className="flex items-center justify-between bg-[#17191d] px-2 py-1.5 text-white lg:hidden">
      <button className="grid size-11 place-items-center" onClick={() => menu.current?.showModal()} aria-label="Abrir menu"><Menu/></button>
      <Marca/>
      <Link href="/dashboard/atividades" aria-label="Atividades" className="grid size-11 place-items-center"><History size={21}/></Link>
    </div>
    <dialog ref={menu} aria-label="Menu" onClick={e => { if (e.clientX > e.currentTarget.getBoundingClientRect().right) menu.current?.close(); }}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[90vw] flex-col bg-[#17191d] text-white open:flex backdrop:bg-black/45">
      <div className="flex shrink-0 items-center justify-between p-3"><div onClick={() => menu.current?.close()}><Marca/></div>
        <button aria-label="Fechar menu" onClick={() => menu.current?.close()} className="grid size-11 place-items-center"><X/></button></div>
      {links(false)}{sair(false)}
    </dialog>
    <nav aria-label="Atalhos" className="oc-mobile-nav fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {atalhos.map(([slug,label,Icon]) => <Link key={slug} href={slug ? "/dashboard/"+slug : "/dashboard"} prefetch={false} aria-current={ativo === slug ? "page" : undefined}
        className="flex min-h-16 flex-col items-center justify-center gap-1 text-[clamp(10px,3vw,13px)] font-semibold aria-[current=page]:text-brand-red"><Icon size={21}/>{label}</Link>)}
    </nav>
  </>;
}
