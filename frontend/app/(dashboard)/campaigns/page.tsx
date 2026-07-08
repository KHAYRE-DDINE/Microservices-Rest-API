"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CheckCircle, Copy, Loader2, Megaphone, Pencil, Plus, Trash2, X, XCircle } from "lucide-react";
import { toast } from "sonner";

type Campaign = {
  id: number;
  name: string;
  affiliateId?: number;
  description?: string;
  commissionRate?: number;
  startDate?: string;
  endDate?: string;
  active?: boolean;
};

const emptyCampaign = {
  name: "",
  affiliateId: "1",
  description: "",
  commissionRate: "10",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  active: true,
};

function isCurrentlyWithinCampaignDates(startDate?: string, endDate?: string) {
  const today = new Date().toISOString().slice(0, 10);
  const startsOk = !startDate || startDate <= today;
  const endsOk = !endDate || endDate >= today;
  return startsOk && endsOk;
}

function isExpiredByDate(endDate?: string) {
  if (!endDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return endDate < today;
}

function isScheduledByDate(startDate?: string) {
  if (!startDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return startDate > today;
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [open, setOpen] = useState(false);

  async function loadCampaigns() {
    setLoading(true);
    try {
      const response = await fetch("/api/backend/campaign/api/campaigns");
      setCampaigns(response.ok ? await response.json() : []);
      if (!response.ok) toast.error("Le service des campagnes est inaccessible");
    } catch {
      setCampaigns([]);
      toast.error("Le service des campagnes est inaccessible");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCampaigns();
  }, []);

  const formDefaults = useMemo(() => {
    if (!editing) return emptyCampaign;
    return {
      name: editing.name ?? "",
      affiliateId: String(editing.affiliateId ?? 1),
      description: editing.description ?? "",
      commissionRate: String(editing.commissionRate ?? 10),
      startDate: editing.startDate ?? emptyCampaign.startDate,
      endDate: editing.endDate ?? "",
      active: editing.active ?? true,
    };
  }, [editing]);

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startDate = String(form.get("startDate"));
    const endDate = String(form.get("endDate")) || "";
    const checkboxActive = form.get("active") === "on";
    const shouldReactivateExpiredCampaign = Boolean(
      editing &&
      isExpiredByDate(editing.endDate) &&
      editing.active === false &&
      isCurrentlyWithinCampaignDates(startDate, endDate),
    );
    const body = {
      name: String(form.get("name")),
      affiliateId: Number(form.get("affiliateId")),
      description: String(form.get("description")),
      commissionRate: Number(form.get("commissionRate")),
      startDate,
      endDate: endDate || null,
      active: shouldReactivateExpiredCampaign ? true : checkboxActive,
    };

    setSaving(true);
    try {
      const response = await fetch(
        editing ? `/api/backend/campaign/api/campaigns/${editing.id}` : "/api/backend/campaign/api/campaigns",
        {
          method: editing ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) throw new Error("save failed");

      toast.success(editing ? "Campagne mise à jour" : "Campagne créée");
      setOpen(false);
      setEditing(null);
      await loadCampaigns();
    } catch {
      toast.error("Impossible d'enregistrer la campagne. Vérifiez le service des campagnes.");
    } finally {
      setSaving(false);
    }
  }

  function startCreate() {
    setEditing(null);
    setOpen(true);
  }

  function startEdit(campaign: Campaign) {
    setEditing(campaign);
    setOpen(true);
  }

  async function deleteCampaign(campaign: Campaign) {
    if (!window.confirm(`Supprimer la campagne "${campaign.name}" ?`)) return;
    try {
      const response = await fetch(`/api/backend/campaign/api/campaigns/${campaign.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      toast.success("Campagne supprimée");
      await loadCampaigns();
    } catch {
      toast.error("Impossible de supprimer la campagne. Vérifiez d'abord les données liées.");
    }
  }

  async function copyId(id: number, label: string) {
    await navigator.clipboard.writeText(String(id));
    toast.success(`ID ${label} copié`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-gray-950">Campagnes</h1>
          <p className="text-gray-500">Gestion des campagnes promotionnelles et des structures de commission.</p>
        </div>
        <button onClick={startCreate} className="flex items-center gap-2 rounded-xl bg-cyan-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-800">
          <Plus className="w-5 h-5" /> Créer une campagne
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 text-gray-600 text-sm border-b border-gray-200">
              <th className="p-4 font-medium">ID</th>
              <th className="p-4 font-medium">Nom</th>
              <th className="p-4 font-medium">Commission %</th>
              <th className="p-4 font-medium">Dates</th>
              <th className="p-4 font-medium">Statut</th>
              <th className="p-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  <Loader2 className="w-8 h-8 mx-auto mb-2 animate-spin" />
                  Chargement des campagnes...
                </td>
              </tr>
            ) : campaigns.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  <Megaphone className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  Aucune campagne trouvée.
                </td>
              </tr>
            ) : (
              campaigns.map((camp) => (
                <tr key={camp.id} className="hover:bg-gray-50 transition">
                  <td className="p-4">
                    <button onClick={() => copyId(camp.id, "Campagne")} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-sm text-gray-700 hover:bg-gray-100" title="Copier l'ID de la campagne">
                      #{camp.id}
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </td>
                  <td className="p-4 font-medium text-gray-900">{camp.name}</td>
                  <td className="p-4 text-gray-600">{camp.commissionRate ?? 0}%</td>
                  <td className="p-4 text-gray-600">
                    {camp.startDate || "Non définie"} - {camp.endDate || "En cours"}
                  </td>
                  <td className="p-4">
                    {isExpiredByDate(camp.endDate) ? (
                      <span className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        <XCircle className="w-3.5 h-3.5" /> Expirée
                      </span>
                    ) : !camp.active ? (
                      <span className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                        <XCircle className="w-3.5 h-3.5" /> En pause
                      </span>
                    ) : isScheduledByDate(camp.startDate) ? (
                      <span className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                        <XCircle className="w-3.5 h-3.5" /> Planifiée
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        <CheckCircle className="w-3.5 h-3.5" /> Active
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button onClick={() => startEdit(camp)} className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-cyan-700 hover:text-white" title="Modifier la campagne">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => deleteCampaign(camp)} className="rounded-lg border border-red-100 p-2 text-red-600 transition hover:bg-red-600 hover:text-white" title="Supprimer la campagne">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div onClick={() => setOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-cyan-950/40 p-4">
          <form onClick={(event) => event.stopPropagation()} onSubmit={saveCampaign} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">{editing ? "Modifier la campagne" : "Créer une campagne"}</h2>
              <button type="button" onClick={() => setOpen(false)} className="rounded-md p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-gray-700 sm:col-span-2">
                Nom
                <input name="name" required minLength={3} maxLength={20} defaultValue={formDefaults.name} placeholder="Campagne d'été 2026" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-medium text-gray-700">
                ID affilié
                <input name="affiliateId" type="number" min={1} defaultValue={formDefaults.affiliateId} placeholder="1" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-medium text-gray-700">
                Commission %
                <input name="commissionRate" type="number" min={0.01} max={99.99} step="0.01" defaultValue={formDefaults.commissionRate} placeholder="10.50" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-medium text-gray-700">
                Date de début
                <input name="startDate" type="date" defaultValue={formDefaults.startDate} placeholder="JJ/MM/AAAA" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-medium text-gray-700">
                Date de fin
                <input name="endDate" type="date" defaultValue={formDefaults.endDate} placeholder="JJ/MM/AAAA" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-medium text-gray-700 sm:col-span-2">
                Description
                <textarea name="description" maxLength={300} defaultValue={formDefaults.description} placeholder="Description détaillée de la campagne promotionnelle..." rows={3} className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input name="active" type="checkbox" defaultChecked={formDefaults.active} className="h-4 w-4 rounded border-gray-300" />
              Campagne active
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50">Annuler</button>
              <button disabled={saving} className="rounded-xl bg-cyan-700 px-4 py-2 text-white hover:bg-cyan-800 disabled:opacity-60">
                {saving ? "Enregistrement..." : "Enregistrer la campagne"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
