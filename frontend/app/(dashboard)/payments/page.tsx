"use client";

import { useEffect, useState } from "react";
import { Copy, CreditCard, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

type Payment = {
  id: number;
  conversionId?: number;
  amount?: number;
  gatewayReference?: string;
  status?: string;
  createdAt?: string;
  processedAt?: string;
};

function newestFirst(a: Payment, b: Payment) {
  const bTime = new Date(b.processedAt || b.createdAt || 0).getTime();
  const aTime = new Date(a.processedAt || a.createdAt || 0).getTime();
  return bTime - aTime || b.id - a.id;
}

function statusLabel(status?: string) {
  if (status === "COMPLETED") return "Réussi";
  if (status === "FAILED") return "Échoué";
  if (status === "REFUNDED") return "Remboursé";
  if (status === "PROCESSING") return "En traitement";
  return "En attente";
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refundingId, setRefundingId] = useState<number | null>(null);

  async function loadPayments() {
    try {
      const response = await fetch("/api/backend/payment/api/payments");
      const data: Payment[] = response.ok ? await response.json() : [];
      setPayments([...data].sort(newestFirst));
      if (!response.ok) toast.error("Le service des paiements est inaccessible");
    } catch {
      setPayments([]);
      toast.error("Le service des paiements est inaccessible");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPayments();
  }, []);

  async function copyId(id: number) {
    await navigator.clipboard.writeText(String(id));
    toast.success("ID de paiement copié");
  }

  async function refundPayment(payment: Payment) {
    if (payment.status !== "COMPLETED") return;
    if (!window.confirm(`Rembourser le paiement #${payment.id} ?`)) return;

    setRefundingId(payment.id);
    try {
      const response = await fetch(`/api/backend/payment/api/payments/${payment.id}/refund`, {
        method: "POST",
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "refund failed");
      }

      toast.success(`Paiement #${payment.id} remboursé`);
      await loadPayments();
    } catch {
      toast.error("Impossible de rembourser ce paiement");
    } finally {
      setRefundingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Paiements</h1>
        <p className="text-gray-500">Suivi financier et références de passerelle (gateway references).</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 text-gray-600 text-sm border-b border-gray-200">
              <th className="p-4 font-medium">ID paiement</th>
              <th className="p-4 font-medium">ID conversion</th>
              <th className="p-4 font-medium">Montant</th>
              <th className="p-4 font-medium">Réf. passerelle (Gateway Ref.)</th>
              <th className="p-4 font-medium">Statut</th>
              <th className="p-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  <Loader2 className="w-8 h-8 mx-auto mb-2 animate-spin" />
                  Chargement des paiements...
                </td>
              </tr>
            ) : payments.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  <CreditCard className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Aucun paiement trouvé.
                </td>
              </tr>
            ) : (
              payments.map((pay) => (
                <tr key={pay.id} className="hover:bg-gray-50 transition">
                  <td className="p-4">
                    <button onClick={() => copyId(pay.id)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-sm font-medium text-gray-900 hover:bg-gray-100" title="Copier l'ID de paiement">
                      #{pay.id}
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </td>
                  <td className="p-4 text-gray-600">CV-{pay.conversionId ?? "N/D"}</td>
                  <td className="p-4 text-gray-900 font-medium">${(pay.amount ?? 0).toFixed(2)}</td>
                  <td className="p-4 text-gray-500 font-mono text-sm">{pay.gatewayReference || "N/D"}</td>
                  <td className="p-4">
                    <span className={`inline-flex items-center py-1 px-2.5 rounded-full text-xs font-medium ${pay.status === "COMPLETED" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}`}>
                      {statusLabel(pay.status)}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => refundPayment(pay)}
                      disabled={pay.status !== "COMPLETED" || refundingId === pay.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                      title={pay.status === "COMPLETED" ? "Rembourser ce paiement" : "Seuls les paiements réussis peuvent être remboursés"}
                    >
                      {refundingId === pay.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                      Refund
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
