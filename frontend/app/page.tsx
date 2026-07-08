"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, CreditCard, Megaphone, Package, Radio, Settings, Users } from "lucide-react";

const sections = [
  { href: "/dashboard", label: "Tableau de bord", value: "Vue opérationnelle", icon: BarChart3, tone: "bg-cyan-50 text-cyan-700" },
  { href: "/campaigns", label: "Campagnes", value: "Règles de commission", icon: Megaphone, tone: "bg-amber-50 text-amber-700" },
  { href: "/products", label: "Produits", value: "Catalogue et liens checkout", icon: Package, tone: "bg-emerald-50 text-emerald-700" },
  { href: "/affiliates", label: "Affiliés", value: "Gestion des partenaires", icon: Users, tone: "bg-violet-50 text-violet-700" },
  { href: "/conversions", label: "Conversions", value: "Ventes et commissions", icon: Radio, tone: "bg-rose-50 text-rose-700" },
  { href: "/payments", label: "Paiements", value: "Suivi de la passerelle (gateway) PayPal", icon: CreditCard, tone: "bg-sky-50 text-sky-700" },
  { href: "/settings", label: "Paramètres", value: "Configuration PayPal", icon: Settings, tone: "bg-slate-100 text-slate-700" },
];

type Campaign = {
  active?: boolean;
};

type Payment = {
  id?: number;
  amount?: number;
  status?: string;
};

type PreviewData = {
  affiliateCount: number;
  activeCampaigns: number;
  totalProcessed: number;
  completedTotal: number;
  failedTotal: number;
  failedPayments: number;
  connected: boolean;
};

const initialPreviewData: PreviewData = {
  affiliateCount: 0,
  activeCampaigns: 0,
  totalProcessed: 0,
  completedTotal: 0,
  failedTotal: 0,
  failedPayments: 0,
  connected: false,
};

function formatCurrency(amount: number) {
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function WelcomePage() {
  const [preview, setPreview] = useState<PreviewData>(initialPreviewData);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadPreviewData() {
      try {
        const [campaignResponse, paymentResponse, affiliateResponse] = await Promise.all([
          fetch("/api/backend/campaign/api/campaigns").catch(() => null),
          fetch("/api/backend/payment/api/payments").catch(() => null),
          fetch("/api/backend/affiliate/api/affiliate").catch(() => null),
        ]);

        const campaigns: Campaign[] = campaignResponse?.ok ? await campaignResponse.json() : [];
        const payments: Payment[] = paymentResponse?.ok ? await paymentResponse.json() : [];
        const affiliates: unknown[] = affiliateResponse?.ok ? await affiliateResponse.json() : [];

        const completedPayments = payments.filter((payment) => payment.status === "COMPLETED");
        const failedPayments = payments.filter((payment) => payment.status === "FAILED");

        setPreview({
          affiliateCount: affiliates.length,
          activeCampaigns: campaigns.filter((campaign) => campaign.active).length,
          totalProcessed: payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
          completedTotal: completedPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
          failedTotal: failedPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
          failedPayments: failedPayments.length,
          connected: Boolean(campaignResponse?.ok && paymentResponse?.ok && affiliateResponse?.ok),
        });
      } finally {
        setLoading(false);
      }
    }

    void loadPreviewData();
  }, []);
  return (
    <main className="min-h-screen bg-[linear-gradient(135deg,#ecfeff_0%,#f8fafc_36%,#fef9c3_100%)] p-4 text-gray-950 md:p-8">
      <section className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl flex-col justify-between overflow-hidden rounded-[2rem] border border-white/80 bg-white/80 shadow-2xl backdrop-blur">
        <div className="grid flex-1 gap-8 p-6 md:grid-cols-[1fr_1.05fr] md:p-10">
          <div className="flex flex-col justify-center">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-cyan-700">Plateforme d&apos;affiliation</p>
            <h1 className="mt-5 max-w-xl text-4xl font-black tracking-tight text-gray-950 md:text-6xl">
              Bienvenue dans votre tableau de bord d&apos;affiliation.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-gray-600">
              Choisissez une section ci-dessous ou ouvrez le tableau de bord principal pour suivre les campagnes, les produits,
              les conversions, les paiements PayPal et les notifications en temps réel.
            </p>
            <div className="mt-6 max-w-xl rounded-2xl border border-cyan-100 bg-white/75 p-4 text-sm leading-6 text-gray-600 shadow-sm">
              Ce tableau de bord centralise le travail quotidien d&apos;une plateforme d&apos;affiliation : création des partenaires,
              lancement des campagnes, publication des produits avec liens de checkout, suivi des conversions générées
              et contrôle des statuts de paiement PayPal. Le flux en direct (live feed) informe l&apos;équipe dès qu&apos;un paiement réussit ou échoue.
            </div>
            <Link
              href="/dashboard"
              className="mt-8 inline-flex w-fit items-center gap-2 rounded-xl bg-cyan-700 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-cyan-800"
            >
              Ouvrir le tableau de bord
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex items-center">
            <div className="w-full rounded-[2rem] border border-white bg-white p-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-200 pb-4">
                <div>
                  <p className="text-sm font-bold text-gray-900">Aperçu du tableau de bord</p>
                  <p className="text-xs text-gray-500">Suivi des paiements en temps réel</p>
                </div>
                <div className={`rounded-full px-3 py-1 text-xs font-bold ${preview.connected ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                  {loading ? "Vérification" : preview.connected ? "Connecté" : "Déconnecté"}
                </div>
              </div>

              <div className="grid gap-4 py-5 sm:grid-cols-2">
                <PreviewCard title="Total traité" value={loading ? "..." : formatCurrency(preview.totalProcessed)} tone="cyan" />
                <PreviewCard title="Campagnes actives" value={loading ? "..." : String(preview.activeCampaigns)} tone="amber" />
                <PreviewCard title="Affiliés" value={loading ? "..." : String(preview.affiliateCount)} tone="emerald" />
                <PreviewCard title="Alertes paiement" value={loading ? "..." : String(preview.failedPayments)} tone="rose" />
              </div>

              <div className="rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-700 to-indigo-700 p-4 text-white">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm font-bold">Flux en direct (Live Feed)</p>
                  <BarChart3 className="h-5 w-5 text-cyan-100" />
                </div>
                <div className="space-y-3">
                  {loading ? (
                    <div className="rounded-xl bg-white/15 px-3 py-3 text-center text-xs font-semibold text-cyan-50">
                      Chargement des totaux de paiement...
                    </div>
                  ) : (
                    <>
                      <FeedLine status="RÉUSSIS" amount={formatCurrency(preview.completedTotal)} />
                      <FeedLine status="ÉCHOUÉS" amount={formatCurrency(preview.failedTotal)} />
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3 border-t border-gray-200 bg-white/85 p-6 md:grid-cols-7">
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <Link key={section.href} href={section.href} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${section.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-bold text-gray-900">{section.label}</p>
                <p className="mt-1 text-xs leading-5 text-gray-500">{section.value}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}

function PreviewCard({ title, value, tone }: { title: string; value: string; tone: "cyan" | "amber" | "emerald" | "rose" }) {
  const tones = {
    cyan: "bg-cyan-50 text-cyan-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-bold uppercase text-gray-400">{title}</p>
      <p className={`mt-3 inline-flex rounded-xl px-3 py-1 text-2xl font-black ${tones[tone]}`}>{value}</p>
    </div>
  );
}

function FeedLine({ status, amount }: { status: string; amount: string }) {
  const complete = status === "COMPLETED" || status === "SUCCESSFUL" || status === "RÉUSSIS";

  return (
    <div className="flex items-center justify-between rounded-xl bg-white/15 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${complete ? "bg-emerald-300" : "bg-red-300"}`} />
        <span className="text-xs font-bold">{status}</span>
      </div>
      <span className="font-mono text-sm font-bold">{amount}</span>
    </div>
  );
}
