"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Activity, CheckCircle2, CreditCard, DollarSign, Loader2, Users, XCircle } from "lucide-react";
import { Client } from "@stomp/stompjs";

type SummaryData = {
  activeCampaigns: number;
  totalPaid: number;
  affiliateCount: number;
  systemUp: boolean;
};

type LiveEvent = {
  id: string;
  message: string;
  amount: number;
  status: string;
  timestamp: string;
};

const initialData: SummaryData = {
  activeCampaigns: 0,
  totalPaid: 0,
  affiliateCount: 0,
  systemUp: false,
};

export default function MainDashboardPage() {
  const [data, setData] = useState<SummaryData>(initialData);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsPage, setEventsPage] = useState(0);
  const [eventsPageSize, setEventsPageSize] = useState(10);
  const [eventsTotalPages, setEventsTotalPages] = useState(0);
  const [eventsTotalElements, setEventsTotalElements] = useState(0);

  const eventsPageRef = useRef(0);
  const eventsPageSizeRef = useRef(10);

  useEffect(() => {
    eventsPageRef.current = eventsPage;
    eventsPageSizeRef.current = eventsPageSize;
  }, [eventsPage, eventsPageSize]);

  useEffect(() => {
    async function getSummaryData() {
      try {
        const [campaignResponse, paymentResponse, affiliateResponse] = await Promise.all([
          fetch("/api/backend/campaign/api/campaigns").catch(() => null),
          fetch("/api/backend/payment/api/payments").catch(() => null),
          fetch("/api/backend/affiliate/api/affiliate").catch(() => null),
        ]);

        const campaigns = campaignResponse?.ok ? await campaignResponse.json() : [];
        const payments = paymentResponse?.ok ? await paymentResponse.json() : [];
        const affiliates = affiliateResponse?.ok ? await affiliateResponse.json() : [];
        const totalPaid = payments.reduce((sum: number, payment: { amount?: number }) => sum + (payment.amount || 0), 0);

        setData({
          activeCampaigns: campaigns.filter((campaign: { active?: boolean }) => campaign.active).length,
          totalPaid,
          affiliateCount: affiliates.length,
          systemUp: Boolean(campaignResponse?.ok && affiliateResponse?.ok),
        });
      } finally {
        setLoading(false);
      }
    }

    void getSummaryData();

    const statusInterval = setInterval(async () => {
      const [campaignResponse, affiliateResponse] = await Promise.all([
        fetch("/api/backend/campaign/api/campaigns", { signal: AbortSignal.timeout(5000) }).catch(() => null),
        fetch("/api/backend/affiliate/api/affiliate", { signal: AbortSignal.timeout(5000) }).catch(() => null),
      ]);
      setData((prev) => ({
        ...prev,
        systemUp: Boolean(campaignResponse?.ok && affiliateResponse?.ok),
      }));
    }, 10000);

    const client = new Client({
      brokerURL: "ws://localhost:8084/ws/notifications-native",
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        client.subscribe("/topic/payments", (message) => {
          if (!message.body) return;
          const parsedEvent = JSON.parse(message.body);
          const newEvent: LiveEvent = {
            id: `${parsedEvent.paymentId}-${Date.now()}`,
            message: parsedEvent.message,
            amount: parsedEvent.amount,
            status: parsedEvent.status,
            timestamp: new Date(parsedEvent.timestamp).toLocaleTimeString(),
          };
          // Only prepend to the current list when we are on the first page,
          // otherwise we avoid shifting the user's paginated view.
          setEvents((prev) =>
            eventsPageRef.current === 0 ? [newEvent, ...prev].slice(0, eventsPageSizeRef.current) : prev,
          );
          setEventsTotalElements((current) => current + 1);

          if (parsedEvent.status === "COMPLETED") {
            setData((prev) => ({
              ...prev,
              totalPaid: prev.totalPaid + parsedEvent.amount,
            }));
          }
        });
      },
      onStompError: (frame) => {
        console.warn("STOMP error:", frame.headers["message"]);
      },
    });

    client.activate();

    return () => {
      clearInterval(statusInterval);
      void client.deactivate();
    };
  }, []);

  useEffect(() => {
    async function loadEventsPage() {
      setEventsLoading(true);
      try {
        const response = await fetch(`/api/backend/payment/api/payments/paged?page=${eventsPage}&size=${eventsPageSize}`).catch(() => null);
        if (!response?.ok) {
          // Fallback: try the flat list endpoint
          const fallbackRes = await fetch(`/api/backend/payment/api/payments`).catch(() => null);
          if (!fallbackRes?.ok) {
            setEvents([]);
            setEventsTotalElements(0);
            setEventsTotalPages(0);
            return;
          }
          const flatList = (await fallbackRes.json()) as Array<{
            id: number;
            status?: string;
            amount?: number;
            failureReason?: string;
            processedAt?: string;
            createdAt?: string;
          }>;
          const pageEvents: LiveEvent[] = flatList.map((p) => ({
            id: String(p.id),
            message:
              p.status === "COMPLETED"
                ? `Paiement de $${(p.amount ?? 0).toFixed(2)} réussi`
                : p.status === "FAILED"
                  ? `Paiement de $${(p.amount ?? 0).toFixed(2)} échoué : ${p.failureReason || "Refusé"}`
                  : `Mise à jour du paiement : ${p.status ?? "PENDING"}`,
            amount: p.amount ?? 0,
            status: p.status || "PENDING",
            timestamp: new Date(p.processedAt || p.createdAt || Date.now()).toLocaleTimeString(),
          }));
          setEvents(pageEvents);
          setEventsTotalElements(flatList.length);
          setEventsTotalPages(1);
          return;
        }

        const json = await response.json();

        // Handle both paged {items, totalElements} and flat array responses
        const isPagedResponse = json && typeof json === "object" && !Array.isArray(json) && "items" in json;

        if (isPagedResponse) {
          const payload = json as {
            items: Array<{
              id: number;
              status?: string;
              amount?: number;
              failureReason?: string;
              processedAt?: string;
              createdAt?: string;
            }>;
            totalElements: number;
            totalPages: number;
          };
          setEventsTotalElements(payload.totalElements ?? 0);
          setEventsTotalPages(payload.totalPages ?? 0);
          const pageEvents: LiveEvent[] = (payload.items ?? []).map((p) => ({
            id: String(p.id),
            message:
              p.status === "COMPLETED"
                ? `Paiement de $${(p.amount ?? 0).toFixed(2)} réussi`
                : p.status === "FAILED"
                  ? `Paiement de $${(p.amount ?? 0).toFixed(2)} échoué : ${p.failureReason || "Refusé"}`
                  : `Mise à jour du paiement : ${p.status ?? "PENDING"}`,
            amount: p.amount ?? 0,
            status: p.status || "PENDING",
            timestamp: new Date(p.processedAt || p.createdAt || Date.now()).toLocaleTimeString(),
          }));
          setEvents(pageEvents);
        } else {
          // Flat array
          const flatList = (Array.isArray(json) ? json : []) as Array<{
            id: number;
            status?: string;
            amount?: number;
            failureReason?: string;
            processedAt?: string;
            createdAt?: string;
          }>;
          const pageEvents: LiveEvent[] = flatList.map((p) => ({
            id: String(p.id),
            message:
              p.status === "COMPLETED"
                ? `Paiement de $${(p.amount ?? 0).toFixed(2)} réussi`
                : p.status === "FAILED"
                  ? `Paiement de $${(p.amount ?? 0).toFixed(2)} échoué : ${p.failureReason || "Refusé"}`
                  : `Mise à jour du paiement : ${p.status ?? "PENDING"}`,
            amount: p.amount ?? 0,
            status: p.status || "PENDING",
            timestamp: new Date(p.processedAt || p.createdAt || Date.now()).toLocaleTimeString(),
          }));
          setEvents(pageEvents);
          setEventsTotalElements(flatList.length);
          setEventsTotalPages(1);
        }
      } finally {
        setEventsLoading(false);
      }
    }

    void loadEventsPage();
  }, [eventsPage, eventsPageSize]);

  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-3xl border border-cyan-100 bg-gradient-to-br from-cyan-700 via-sky-700 to-indigo-700 text-white shadow-xl">
        <div className="grid gap-8 p-6 md:grid-cols-[1.4fr_1fr] md:p-8">
          <div>
            <p className="text-sm font-semibold text-cyan-300">Tableau de bord principal</p>
            <h1 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight md:text-4xl">
              Suivi des opérations d&apos;affiliation, des résultats de passerelle (gateway) et de l&apos;activité des paiements.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-gray-300">
              Cet espace regroupe les performances des campagnes, les paiements traités, les partenaires actifs et les
              événements WebSocket (live events) en temps réel provenant de la passerelle de paiement (payment gateway).
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/10 p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-200">État de la passerelle (Gateway Status)</span>
              {loading ? <Loader2 className="h-5 w-5 animate-spin text-gray-300" /> : <Activity className="h-5 w-5 text-cyan-300" />}
            </div>
            <div className={`mt-5 text-2xl font-bold ${data.systemUp ? "text-emerald-300" : "text-red-300"}`}>
              {loading ? "Vérification" : data.systemUp ? "Connectée" : "Déconnectée"}
            </div>
            <p className="mt-2 text-sm text-gray-300">Les API affiliés et campagnes sont vérifiées toutes les 10 secondes.</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <SummaryCard title="Affiliés" icon={<Users className="h-5 w-5" />} value={loading ? "..." : data.affiliateCount} note="Partenaires enregistrés" accent="emerald" />
        <SummaryCard title="Total traité" icon={<CreditCard className="h-5 w-5" />} value={loading ? "..." : `$${data.totalPaid.toFixed(2)}`} note="Volume de la passerelle (gateway)" accent="cyan" />
        <SummaryCard title="Campagnes" icon={<Activity className="h-5 w-5" />} value={loading ? "..." : data.activeCampaigns} note="Offres actives" accent="amber" />
        <SummaryCard title="Flux en direct (Live Feed)" icon={<DollarSign className="h-5 w-5" />} value={events.length} note="Événements récents" accent="rose" />
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <div>
            <h2 className="font-bold text-gray-900">Flux en direct (Live Feed)</h2>
            <p className="text-sm text-gray-500">Notifications de paiement en temps réel via WebSocket/STOMP (live stream).</p>
          </div>
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-600">{eventsTotalElements} événements</span>
        </div>

        {eventsLoading ? (
          <div className="flex h-44 flex-col items-center justify-center text-gray-400">
            <Loader2 className="mb-2 h-8 w-8 animate-spin opacity-50" />
            Chargement du Live Feed
          </div>
        ) : events.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center text-gray-400">
            <Activity className="mb-2 h-8 w-8 opacity-50" />
            En attente d&apos;événements en direct
          </div>
        ) : (
          <>
            <ul className="divide-y divide-gray-100">
              {events.map((event) => (
                <li key={event.id} className="flex items-center gap-4 px-6 py-4 transition hover:bg-gray-50">
                  <div
                    className={`rounded-xl p-2 ${
                      event.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-700"
                        : event.status === "FAILED"
                          ? "bg-red-100 text-red-700"
                          : "bg-cyan-100 text-cyan-700"
                    }`}
                  >
                    {event.status === "COMPLETED" ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : event.status === "FAILED" ? (
                      <XCircle className="h-5 w-5" />
                    ) : (
                      <Activity className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">{event.message}</p>
                    <p className="text-xs text-gray-500">{event.timestamp}</p>
                  </div>
                  <div className="font-mono text-sm font-bold text-gray-900">${event.amount.toFixed(2)}</div>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-6 py-4">
              <div className="text-xs font-semibold text-gray-500">
                Page {eventsPage + 1} / {Math.max(1, eventsTotalPages)}
              </div>

              <div className="flex items-center gap-2">
                <button
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => setEventsPage((p) => Math.max(0, p - 1))}
                  disabled={eventsPage === 0}
                >
                  Précédent
                </button>
                <button
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => setEventsPage((p) => (eventsTotalPages > 0 ? Math.min(eventsTotalPages - 1, p + 1) : p))}
                  disabled={eventsTotalPages === 0 || eventsPage >= eventsTotalPages - 1}
                >
                  Suivant
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-gray-600">
                <span>Par page</span>
                <select
                  className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-bold text-gray-700"
                  value={eventsPageSize}
                  onChange={(e) => {
                    setEventsPageSize(Number(e.target.value));
                    setEventsPage(0);
                  }}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  title,
  icon,
  value,
  note,
  accent,
}: {
  title: string;
  icon: ReactNode;
  value: string | number;
  note: string;
  accent: "emerald" | "cyan" | "amber" | "rose";
}) {
  const accents = {
    emerald: "bg-emerald-50 text-emerald-700",
    cyan: "bg-cyan-50 text-cyan-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-gray-500">{title}</h3>
        <div className={`rounded-xl p-2 ${accents[accent]}`}>{icon}</div>
      </div>
      <div className="mt-5 text-3xl font-bold tracking-tight text-gray-950">{value}</div>
      <p className="mt-1 text-sm text-gray-500">{note}</p>
    </div>
  );
}
