"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Copy, Loader2, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";

type Affiliate = {
  id: number | string;
  name: string;
  email: string;
  phone?: string;
  website?: string;
  active?: boolean;
  totalEarned?: number;
  totalconversions?: number;
};

const emptyAffiliate = {
  name: "",
  email: "",
  phone: "",
  website: "",
  active: true,
};

export default function AffiliatesPage() {
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Affiliate | null>(null);

  async function loadAffiliates() {
    setLoading(true);
    try {
      const response = await fetch("/api/backend/affiliate/api/affiliate");
      setAffiliates(response.ok ? await response.json() : []);
      if (!response.ok) toast.error("Le service des affiliés est inaccessible");
    } catch {
      setAffiliates([]);
      toast.error("Le service des affiliés est inaccessible");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAffiliates();
  }, []);

  const formDefaults = useMemo(() => {
    if (!editing) return emptyAffiliate;
    return {
      name: editing.name ?? "",
      email: editing.email ?? "",
      phone: editing.phone ?? "",
      website: editing.website ?? "",
      active: editing.active ?? true,
    };
  }, [editing]);

  async function saveAffiliate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      name: String(form.get("name")),
      email: String(form.get("email")),
      phone: String(form.get("phone")),
      website: String(form.get("website")),
      active: form.get("active") === "on",
    };

    setSaving(true);
    try {
      const response = await fetch(
        editing ? `/api/backend/affiliate/api/affiliate/${editing.id}` : "/api/backend/affiliate/api/affiliate",
        {
          method: editing ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) throw new Error("save failed");
      toast.success(editing ? "Affilié mis à jour" : "Affilié ajouté");
      setOpen(false);
      setEditing(null);
      await loadAffiliates();
    } catch {
      toast.error("Impossible d'enregistrer l'affilié. Vérifiez le service des affiliés.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAffiliate(affiliate: Affiliate) {
    if (!window.confirm(`Supprimer l'affilié "${affiliate.name}" ?`)) return;
    try {
      const response = await fetch(`/api/backend/affiliate/api/affiliate/${affiliate.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      toast.success("Affilié supprimé");
      await loadAffiliates();
    } catch {
      toast.error("Impossible de supprimer l'affilié. Vérifiez d'abord les données liées.");
    }
  }

  function startCreate() {
    setEditing(null);
    setOpen(true);
  }

  function startEdit(affiliate: Affiliate) {
    setEditing(affiliate);
    setOpen(true);
  }

  async function copyId(id: number | string) {
    await navigator.clipboard.writeText(String(id));
    toast.success("ID de l'affilié copié");
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-gray-950">Affiliés</h1>
          <p className="mt-1 text-gray-500">Gestion des partenaires, conversions liées et aperçu des gains.</p>
        </div>
        <button onClick={startCreate} className="inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-800">
          <Plus className="h-5 w-5" /> Ajouter un affilié
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-sm text-gray-600">
              <th className="p-4 font-bold">ID</th>
              <th className="p-4 font-bold">Partenaire</th>
              <th className="p-4 font-bold">Contact</th>
              <th className="p-4 font-bold">Performance</th>
              <th className="p-4 font-bold">Statut</th>
              <th className="p-4 text-right font-bold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-gray-500">
                  <Loader2 className="mx-auto mb-2 h-8 w-8 animate-spin" />
                  Chargement des affiliés...
                </td>
              </tr>
            ) : affiliates.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-gray-500">
                  <Users className="mx-auto mb-2 h-8 w-8 opacity-50" />
                  Aucun affilié trouvé.
                </td>
              </tr>
            ) : (
              affiliates.map((affiliate) => (
                <tr key={String(affiliate.id)} className="transition hover:bg-gray-50">
                  <td className="p-4">
                    <button onClick={() => copyId(affiliate.id)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 font-mono text-sm font-semibold text-gray-700 hover:bg-gray-50">
                      #{affiliate.id}
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </td>
                  <td className="p-4">
                    <p className="font-bold text-gray-950">{affiliate.name}</p>
                    <p className="text-sm text-gray-500">{affiliate.website || "Aucun site web"}</p>
                  </td>
                  <td className="p-4">
                    <p className="text-sm font-medium text-gray-800">{affiliate.email}</p>
                    <p className="text-sm text-gray-500">{affiliate.phone || "Aucun téléphone"}</p>
                  </td>
                  <td className="p-4">
                    <p className="text-sm font-bold text-emerald-700">${(affiliate.totalEarned ?? 0).toFixed(2)}</p>
                    <p className="text-xs text-gray-500">{affiliate.totalconversions ?? 0} conversions</p>
                  </td>
                  <td className="p-4">
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${affiliate.active ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-700"}`}>
                      {affiliate.active ? "Actif" : "Inactif"}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button onClick={() => startEdit(affiliate)} className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-cyan-700 hover:text-white" title="Modifier l'affilié">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => deleteAffiliate(affiliate)} className="rounded-lg border border-red-100 p-2 text-red-600 transition hover:bg-red-600 hover:text-white" title="Supprimer l'affilié">
                        <Trash2 className="h-4 w-4" />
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
          <form onClick={(event) => event.stopPropagation()} onSubmit={saveAffiliate} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-gray-950">{editing ? "Modifier l'affilié" : "Ajouter un affilié"}</h2>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="block text-sm font-bold text-gray-700">
              Nom
              <input name="name" required minLength={3} maxLength={20} defaultValue={formDefaults.name} placeholder="Khirdin Ahrar" className="mt-1 w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
            </label>
            <label className="block text-sm font-bold text-gray-700">
              Email
              <input name="email" required type="email" defaultValue={formDefaults.email} placeholder="khirdin.ahrar@exemple.com" className="mt-1 w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-gray-700">
              Téléphone
                <input name="phone" defaultValue={formDefaults.phone} placeholder="+212 6 12 34 56 78" className="mt-1 w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="block text-sm font-bold text-gray-700">
                Site web
                <input name="website" defaultValue={formDefaults.website} placeholder="https://khayreddine.com" className="mt-1 w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
              <input name="active" type="checkbox" defaultChecked={formDefaults.active} className="h-4 w-4 rounded border-gray-300" />
              Affilié actif
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">Annuler</button>
              <button disabled={saving} className="rounded-xl bg-cyan-700 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-60">
                {saving ? "Enregistrement..." : "Enregistrer l'affilié"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
