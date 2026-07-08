"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, ImageIcon, Link as LinkIcon, Loader2, Package, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

type Product = {
  id: number;
  name: string;
  sku?: string;
  description?: string;
  price?: number;
  commissionPercentage?: number;
  category?: string;
  imageUrl?: string;
  affiliateId?: number;
  campaignId?: number;
  active?: boolean;
};

const emptyProduct = {
  name: "",
  description: "",
  price: "49.00",
  sku: "",
  category: "",
  imageUrl: "",
  affiliateId: "1",
  campaignId: "",
  active: true,
};

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  async function loadProducts() {
    setLoading(true);
    try {
      const response = await fetch("/api/backend/product/api/products");
      setProducts(response.ok ? await response.json() : []);
      if (!response.ok) toast.error("Le service des produits est inaccessible");
    } catch {
      setProducts([]);
      toast.error("Le service des produits est inaccessible");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProducts();
  }, []);

  const formDefaults = useMemo(() => {
    if (!editing) return emptyProduct;
    return {
      name: editing.name ?? "",
      description: editing.description ?? "",
      price: String(editing.price ?? "49.00"),
      sku: editing.sku ?? "",
      category: editing.category ?? "",
      imageUrl: editing.imageUrl ?? "",
      affiliateId: String(editing.affiliateId ?? 1),
      campaignId: editing.campaignId ? String(editing.campaignId) : "",
      active: editing.active ?? true,
    };
  }, [editing]);

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      name: String(form.get("name")),
      description: String(form.get("description")),
      price: Number(form.get("price")),
      sku: String(form.get("sku")),
      category: String(form.get("category")),
      imageUrl: String(form.get("imageUrl")),
      affiliateId: Number(form.get("affiliateId")),
      campaignId: Number(form.get("campaignId")) || null,
      active: form.get("active") === "on",
    };

    setSaving(true);
    try {
      const response = await fetch(
        editing ? `/api/backend/product/api/products/${editing.id}` : "/api/backend/product/api/products",
        {
          method: editing ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) throw new Error("save failed");
      toast.success(editing ? "Produit mis à jour" : "Produit ajouté");
      setOpen(false);
      setEditing(null);
      await loadProducts();
    } catch {
      toast.error("Impossible d'enregistrer le produit. Vérifiez le service des produits.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Supprimer le produit "${product.name}" ?`)) return;
    try {
      const response = await fetch(`/api/backend/product/api/products/${product.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      toast.success("Produit supprimé");
      await loadProducts();
    } catch {
      toast.error("Impossible de supprimer le produit. Vérifiez d'abord les données liées.");
    }
  }

  function startCreate() {
    setEditing(null);
    setOpen(true);
  }

  function startEdit(product: Product) {
    setEditing(product);
    setOpen(true);
  }

  async function copyTrackingLink(product: Product) {
    const path = `/checkout?aff=${product.affiliateId ?? ""}&camp=${product.campaignId ?? ""}&prod=${product.id}`;
    await navigator.clipboard.writeText(`${window.location.origin}${path}`);
    toast.success("Lien de tracking copié");
  }

  async function copyId(id: number, label: string) {
    await navigator.clipboard.writeText(String(id));
    toast.success(`ID ${label} copié`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-gray-950">Produits</h1>
          <p className="mt-1 text-gray-500">Gestion du catalogue, des images produit et des liens de checkout.</p>
        </div>
        <button onClick={startCreate} className="flex items-center gap-2 rounded-xl bg-cyan-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-800">
          <Plus className="h-5 w-5" /> Ajouter un produit
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white p-12 text-gray-500 shadow-sm">
          <Loader2 className="mb-3 h-12 w-12 animate-spin" />
          <p>Chargement des produits...</p>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white p-12 text-gray-500 shadow-sm">
          <Package className="mb-3 h-12 w-12 opacity-50" />
          <p>Aucun produit trouvé.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {products.map((prod) => (
            <article key={prod.id} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
              {prod.imageUrl ? (
                <div
                  className="h-44 bg-cover bg-center"
                  style={{ backgroundImage: `url(${prod.imageUrl})` }}
                  aria-label={`${prod.name} product image`}
                />
              ) : (
                <div className="flex h-44 items-center justify-center bg-gradient-to-br from-gray-100 to-cyan-50 text-gray-400">
                  <ImageIcon className="h-10 w-10" />
                </div>
              )}

              <div className="space-y-5 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-black text-gray-950">{prod.name}</h3>
                    <p className="mt-1 text-xs font-bold uppercase tracking-wide text-gray-400">{prod.category || "Sans catégorie"}</p>
                  </div>
                  <div className="rounded-xl bg-cyan-50 px-3 py-1.5 text-sm font-black text-cyan-700">
                    ${(prod.price ?? 0).toFixed(2)}
                  </div>
                </div>

                <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-5 text-gray-500">
                  {prod.description || "Aucune description fournie."}
                </p>

                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-gray-50 p-3 text-center">
                  <Metric label="Produit" value={`#${prod.id}`} onClick={() => copyId(prod.id, "Produit")} />
                  <Metric label="Affilié" value={prod.affiliateId ? `#${prod.affiliateId}` : "N/D"} onClick={() => prod.affiliateId && copyId(prod.affiliateId, "Affilié")} />
                  <Metric label="Campagne" value={prod.campaignId ? `#${prod.campaignId}` : "N/D"} onClick={() => prod.campaignId && copyId(prod.campaignId, "Campagne")} />
                </div>

                <div className="flex items-center gap-2">
                  <button onClick={() => copyTrackingLink(prod)} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold text-gray-700 transition hover:bg-gray-50">
                    <LinkIcon className="h-4 w-4" /> Copier le lien
                  </button>
                  <Link href={`/checkout?aff=${prod.affiliateId ?? ""}&camp=${prod.campaignId ?? ""}&prod=${prod.id}`} target="_blank" className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-3 py-2 text-sm font-bold text-white transition hover:bg-cyan-800">
                    <ExternalLink className="h-4 w-4" /> Checkout
                  </Link>
                </div>

                <div className="flex items-center justify-between border-t border-gray-100 pt-4">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${prod.active ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-700"}`}>
                    {prod.active ? "Actif" : "Inactif"}
                  </span>
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(prod)} className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-cyan-700 hover:text-white" title="Modifier le produit">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => deleteProduct(prod)} className="rounded-lg border border-red-100 p-2 text-red-600 transition hover:bg-red-600 hover:text-white" title="Supprimer le produit">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {open && (
        <div onClick={() => setOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-cyan-950/40 p-4">
          <form onClick={(event) => event.stopPropagation()} onSubmit={saveProduct} className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-gray-950">{editing ? "Modifier le produit" : "Ajouter un produit"}</h2>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-bold text-gray-700 sm:col-span-2">
                Nom
                <input name="name" required minLength={3} maxLength={150} defaultValue={formDefaults.name} placeholder="T-shirt en coton bio" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700">
                Prix
                <input name="price" required type="number" min={0.01} step="0.01" defaultValue={formDefaults.price} placeholder="49.99" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700">
                SKU
                <input name="sku" defaultValue={formDefaults.sku} placeholder="SKU-123-UNIQUE" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700">
                Catégorie
                <input name="category" defaultValue={formDefaults.category} placeholder="Vêtements" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700">
                URL de l&apos;image
                <input name="imageUrl" type="url" defaultValue={formDefaults.imageUrl} placeholder="https://example.com/image.png" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700">
                ID affilié
                <input name="affiliateId" required type="number" min={1} defaultValue={formDefaults.affiliateId} placeholder="1" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700">
                ID campagne
                <input name="campaignId" type="number" min={1} defaultValue={formDefaults.campaignId} placeholder="2" className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
              <label className="space-y-1 text-sm font-bold text-gray-700 sm:col-span-2">
                Description
                <textarea name="description" maxLength={1000} rows={3} defaultValue={formDefaults.description} placeholder="Description détaillée du produit, ses caractéristiques et ses avantages..." className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 p-2.5 outline-none focus:ring-2 focus:ring-cyan-500" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
              <input name="active" type="checkbox" defaultChecked={formDefaults.active} className="h-4 w-4 rounded border-gray-300" />
              Produit actif
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">Annuler</button>
              <button disabled={saving} className="rounded-xl bg-cyan-700 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-60">
                {saving ? "Enregistrement..." : "Enregistrer le produit"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-xl bg-white px-2 py-2 text-left transition hover:bg-gray-100">
      <span className="block text-[10px] font-bold uppercase tracking-wide text-gray-400">{label}</span>
      <span className="mt-1 flex items-center gap-1 font-mono text-sm font-bold text-gray-800">
        {value}
        {value !== "N/D" && <Copy className="h-3 w-3 text-gray-400" />}
      </span>
    </button>
  );
}
