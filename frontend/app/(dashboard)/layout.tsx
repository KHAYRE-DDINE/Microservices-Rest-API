"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Activity, BarChart3, CreditCard, Home, Megaphone, Package, Settings, Users } from "lucide-react";
import { NotificationBell } from "@/components/notification-bell";
import { SystemStatusIndicator } from "@/components/system-status-indicator";

const navigation = [
  { href: "/dashboard", label: "Tableau de bord", icon: BarChart3 },
  { href: "/campaigns", label: "Campagnes", icon: Megaphone },
  { href: "/products", label: "Produits", icon: Package },
  { href: "/affiliates", label: "Affiliés", icon: Users },
  { href: "/conversions", label: "Conversions", icon: Activity },
  { href: "/payments", label: "Paiements", icon: CreditCard },
];

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-[#f5f7fb] text-gray-950">
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-gray-200 bg-white/95 px-5 py-5 shadow-sm lg:flex lg:flex-col">
        <Link href="/" className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-700 text-white shadow-md">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">Affiliate Pro</p>
            <p className="text-xs font-medium text-gray-500">Opérations marketing</p>
          </div>
        </Link>

        <nav className="mt-8 flex-1 space-y-1.5">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active ? "bg-cyan-700 text-white shadow-sm" : "text-gray-600 hover:bg-cyan-700 hover:text-white"
                }`}
              >
                <Icon className={`h-5 w-5 transition ${active ? "text-white" : "text-gray-400 group-hover:text-white"}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
          <p className="text-sm font-bold text-gray-900">Flux des paiements (Payment Stream)</p>
          <p className="mt-1 text-xs leading-5 text-gray-500">
            Les événements WebSocket (live events) de PayPal et du service de paiement alimentent le tableau de bord instantanément.
          </p>
        </div>

        <Link
          href="/settings"
          className={`mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
            isActivePath(pathname, "/settings") ? "bg-cyan-700 text-white shadow-sm" : "text-gray-600 hover:bg-cyan-700 hover:text-white"
          }`}
        >
          <Settings className={`h-5 w-5 ${isActivePath(pathname, "/settings") ? "text-white" : "text-gray-400"}`} />
          Paramètres
        </Link>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/85 px-4 py-3 backdrop-blur md:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-700 text-white">
                <Home className="h-5 w-5" />
              </div>
              <span className="font-bold">Affiliate Pro</span>
            </div>
            <div className="hidden lg:block">
              <p className="text-sm font-semibold text-gray-500">Console opérationnelle</p>
              <p className="text-xs text-gray-400">Campagnes, conversions, paiements et événements de passerelle (gateway events) en direct</p>
            </div>
            <div className="flex items-center gap-4">
              <NotificationBell />
              <SystemStatusIndicator />
            </div>
          </div>
        </header>

        <div className="flex-1 p-4 md:p-8">{children}</div>
      </main>
    </div>
  );
}
