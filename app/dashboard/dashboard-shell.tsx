"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PanelLeft, History } from "lucide-react";
import "./financeiro.css";
import { Sidebar } from "./sidebar";

type PageMeta = {
  eyebrow: string;
  title: string;
  description: string;
};

const PAGE_LABELS: Record<string, PageMeta> = {
  "/dashboard/central-obras": {eyebrow:"Obra",title:"Clientes e projetos",description:"Organize clientes, obras e revisões de documentos."},
  "/dashboard": {
    eyebrow: "Visão geral",
    title: "Dashboard financeiro",
    description: "Acompanhe orçamento, gastos e evolução das obras.",
  },
  "/dashboard/despesas": {
    eyebrow: "Financeiro",
    title: "Lançamentos",
    description: "Revise e acompanhe as despesas recebidas pelo WhatsApp.",
  },
  "/dashboard/obras": {
    eyebrow: "Operação",
    title: "Obras",
    description: "Gerencie projetos e seus respectivos orçamentos.",
  },
  "/dashboard/materiais": {
    eyebrow: "Cadastros",
    title: "Materiais",
    description: "Organize os materiais usados nos lançamentos.",
  },
  "/dashboard/categorias": {
    eyebrow: "Cadastros",
    title: "Categorias",
    description: "Padronize os grupos usados nos lançamentos e no WhatsApp.",
  },
  "/dashboard/fornecedores": {
    eyebrow: "Cadastros",
    title: "Fornecedores",
    description: "Mantenha os dados dos fornecedores atualizados.",
  },
  "/dashboard/atividades": {
    eyebrow: "Auditoria",
    title: "Atividades",
    description: "Consulte tudo o que foi alterado no módulo.",
  },
  "/dashboard/lixeira": {
    eyebrow: "Recuperação",
    title: "Lixeira",
    description: "Restaure itens removidos ou apague definitivamente.",
  },
  "/dashboard/numeros": {
    eyebrow: "WhatsApp",
    title: "Acessos autorizados",
    description: "Controle quem pode registrar informações pelo bot.",
  },
};

function getPageMeta(pathname: string) {
  if (pathname.startsWith("/dashboard/obras/")) return {eyebrow:"Obras",title:"Minha obra",description:"Projetos, documentos e cliente no mesmo lugar."};
  const exact = PAGE_LABELS[pathname];
  if (exact) return exact;

  if (pathname.startsWith("/dashboard/despesas/relatorio")) {
    return {
      eyebrow: "Financeiro",
      title: "Relatório de despesas",
      description: "Resumo visual e detalhamento dos lançamentos filtrados.",
    };
  }

  const base = Object.keys(PAGE_LABELS)
    .filter((path) => path !== "/dashboard")
    .find((path) => pathname.startsWith(`${path}/`));

  if (base === "/dashboard/despesas") {
    return { ...PAGE_LABELS[base], title: "Editar lançamento" };
  }
  if (base === "/dashboard/fornecedores") {
    return { ...PAGE_LABELS[base], title: "Editar fornecedor" };
  }
  return PAGE_LABELS["/dashboard"];
}

function getPrimaryAction(pathname: string) {
  if (pathname.startsWith("/dashboard/despesas")) {
    return {
      href: "/dashboard/despesas/relatorio",
      label: "Gerar relatório",
      icon: "↧",
    };
  }

  if (pathname.startsWith("/dashboard/lixeira")) {
    return {
      href: "/dashboard/obras",
      label: "Ver obras",
      icon: "↗",
    };
  }

  return {
    href: "/dashboard/despesas",
    label: "Ver lançamentos",
    icon: "↗",
  };
}

export function DashboardShell({ children, usuario }: { children: React.ReactNode; usuario: string }) {
  const [mini, recolher] = useState(false);
  const pathname = usePathname();
  const meta = getPageMeta(pathname);
  const action = getPrimaryAction(pathname);

  const financeiro = pathname === "/dashboard" || pathname === "/dashboard/despesas" || pathname === "/dashboard/despesas/calendario";
  return (
    <div className="oc-shell flex min-h-screen min-w-0 flex-1 flex-col lg:flex-row print:block">
      <div className="shrink-0 print:hidden"><Sidebar mini={mini} usuario={usuario}/></div>
      <div className="min-w-0 flex-1">
        <header className="oc-top print:hidden">
          <button className="hidden size-11 shrink-0 items-center justify-center rounded-lg hover:bg-gray-100 lg:flex"
            aria-label={mini ? "Expandir menu" : "Recolher menu"} aria-expanded={!mini} onClick={() => recolher(!mini)}>
            <PanelLeft size={20}/>
          </button>
          {financeiro ? <div id="obra-topo" className="min-w-0 flex-1"/> : <span className="flex-1 text-sm font-semibold">{meta.eyebrow}</span>}
          <Link href="/dashboard/numeros" className="hidden items-center gap-2 text-sm sm:flex"><span className="size-2 rounded-full bg-status-success"/>WhatsApp</Link>
          <Link href="/dashboard/atividades" title="Atividades" aria-label="Atividades" className="hidden border-l border-gray-200 px-4 lg:block"><History size={19}/></Link>
        </header>
        <main className="mx-auto w-full max-w-[1500px] min-w-0 px-3 py-4 sm:px-6 sm:py-6 xl:px-8 print:max-w-none print:p-0">
          {!financeiro && <header className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div><h1 className="text-2xl font-bold">{meta.title}</h1><p className="text-sm text-gray-600">{meta.description}</p></div>
            <Link href={action.href} className="oc-button oc-button-dark">{action.label}</Link>
          </header>}
          {children}
        </main>
      </div>
    </div>
  );
}
