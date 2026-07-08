"use client";

import { CheckCircle2, ShieldCheck, Loader2 } from "lucide-react";
import { useState, Suspense, useEffect, Component, ReactNode, ErrorInfo } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  PayPalScriptProvider,
  PayPalButtons,
  FUNDING,
  usePayPalScriptReducer
} from "@paypal/react-paypal-js";

type PaypalPublicSettings = {
  clientId: string;
  environment: string;
};

type CheckoutProduct = {
  name: string;
  category?: string;
  price: number;
  description?: string;
};

type CheckoutCampaign = {
  id: number;
  name: string;
  description?: string | null;
  active: boolean;
  enabled?: boolean;
  startDate?: string | null;
  endDate?: string | null;
};

type PaypalOrderResponse = {
  id?: string;
  error?: string;
};

async function createPaypalOrderViaBackend(product: CheckoutProduct, referenceId: string, customId: string) {
  const response = await fetch("/api/backend/payment/api/payments/paypal/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: product.price,
      currency: "USD",
      referenceId,
      customId
    })
  });

  const payload = await response.json() as PaypalOrderResponse;
  if (!response.ok || !payload.id) {
    throw new Error(payload.error || "Unable to create PayPal order");
  }

  return payload.id;
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

function isInstrumentDeclined(error: unknown) {
  if (typeof error !== "object" || error === null) return false;
  const paypalError = error as { name?: unknown; message?: unknown };
  return paypalError.name === "INSTRUMENT_DECLINED" ||
    (typeof paypalError.message === "string" && paypalError.message.includes("INSTRUMENT_DECLINED"));
}

class PaymentErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; fallback: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, errorInfo: ErrorInfo) {
    console.error("PayPal Script Loading Error caught by boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const PayPalCardButtonWrapper = ({
  product,
  setIsProcessing,
  recordFullTransaction,
  recordFailedTransaction,
  setTransactionId,
  setIsSuccess,
  prod,
  aff,
  camp
}: {
  product: CheckoutProduct;
  setIsProcessing: (v: boolean) => void;
  recordFullTransaction: (method: string, externalRef: string) => Promise<string>;
  recordFailedTransaction: (method: string, reason: string, gatewayRef?: string) => Promise<void>;
  setTransactionId: (v: string) => void;
  setIsSuccess: (v: boolean) => void;
  prod: string;
  aff: string;
  camp: string;
}) => {
  const [{ isPending, isRejected }] = usePayPalScriptReducer();

  if (isPending) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-3 bg-gray-50/50 rounded-2xl border border-gray-100 min-h-[200px]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-gray-500">Initialisation de la passerelle de paiement sécurisée (payment gateway)...</p>
      </div>
    );
  }

  if (isRejected) {
    return (
      <div className="p-6 bg-red-50 text-red-800 rounded-2xl border border-red-100 min-h-[200px] flex flex-col justify-center">
        <h3 className="font-bold text-base flex items-center gap-2">
          <span>⚠️ Passerelle de paiement indisponible (Payment Gateway Unavailable)</span>
        </h3>
        <p className="text-sm text-red-600 leading-relaxed">
          Impossible de charger les scripts PayPal sécurisés. Veuillez rafraîchir la page ou essayer une autre connexion.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 bg-gray-50/50 p-5 rounded-2xl border border-gray-100">
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Carte de débit ou de crédit</span>
          <div className="flex gap-1">
            <span className="text-[10px] bg-white border border-gray-200 px-1.5 py-0.5 rounded font-mono text-gray-400 font-bold">VISA</span>
            <span className="text-[10px] bg-white border border-gray-200 px-1.5 py-0.5 rounded font-mono text-gray-400 font-bold">MC</span>
            <span className="text-[10px] bg-white border border-gray-200 px-1.5 py-0.5 rounded font-mono text-gray-400 font-bold">AMEX</span>
            <span className="text-[10px] bg-white border border-gray-200 px-1.5 py-0.5 rounded font-mono text-gray-400 font-bold">DISC</span>
          </div>
        </div>
        <p className="text-xs text-gray-400">
          Paiements par carte sécurisés et traités instantanément via PayPal.
        </p>
      </div>

      <PayPalButtons
        fundingSource={FUNDING.CARD}
        style={{ layout: "vertical", shape: "rect", height: 48 }}
        createOrder={() => {
          const customId = JSON.stringify({ aff: Number(aff), camp: Number(camp), prod: Number(prod) });
          return createPaypalOrderViaBackend(product, `checkout-card-${aff}-${camp}-${prod}-${Date.now()}`, customId);
        }}
        onApprove={async (data, actions) => {
          if (!actions.order) return;
          setIsProcessing(true);
          try {
            const capture = await actions.order.capture();
            const captureId = capture.purchase_units?.[0]?.payments?.captures?.[0]?.id || capture.id;
            if (capture.status !== "COMPLETED") {
              await recordFailedTransaction("CREDIT_CARD_DECLINED", "Carte refusée. Statut : " + capture.status, captureId);
              toast.error("Paiement refusé. Veuillez réessayer.");
              return;
            }
            if (!captureId) throw new Error("Transaction ID missing");
            const txId = await recordFullTransaction("CREDIT_CARD", captureId);
            setTransactionId(txId);
            setIsSuccess(true);
            toast.success("Paiement par carte capturé avec succès !");
          } catch (err: unknown) {
            await recordFailedTransaction("CREDIT_CARD_DECLINED", getErrorMessage(err, "Carte refusée"));
            if (isInstrumentDeclined(err)) {
              toast.warning("Paiement refusé. Veuillez essayer une autre carte.");
              return actions.restart();
            }
            toast.error("Capture échouée.");
          } finally {
            setIsProcessing(false);
          }
        }}
        onError={async (err) => {
          const errMsg = getErrorMessage(err, "Erreur de paiement par carte");
          await recordFailedTransaction("CREDIT_CARD_FAILED", errMsg);
          toast.error("Une erreur s'est produite lors du paiement par carte.");
          setIsProcessing(false);
        }}
      />
    </div>
  );
};


function InvalidCheckoutPage({ missingParams }: { missingParams: string[] }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-red-100 rounded-2xl p-6 shadow-sm">
        <h1 className="text-lg font-bold text-red-700">Lien de checkout invalide</h1>
        <p className="mt-2 text-sm text-gray-600">
          Paramètres manquants ou invalides : <span className="font-mono">{missingParams.join(", ")}</span>.
        </p>
        <p className="mt-2 text-sm text-gray-600">
          Le paiement ne peut pas être traité sans attribution (affilié/campagne/produit).
        </p>
      </div>
    </div>
  );
}

function CheckoutContent() {
  const searchParams = useSearchParams();

  function parseRequiredPositiveInt(value: string | null) {
    if (!value) return null;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    return parsed;
  }

  const affParamRaw = searchParams.get("aff");
  const campParamRaw = searchParams.get("camp");
  const prodParamRaw = searchParams.get("prod");

  const affId = parseRequiredPositiveInt(affParamRaw);
  const campId = parseRequiredPositiveInt(campParamRaw);
  const prodId = parseRequiredPositiveInt(prodParamRaw);

  const missingParams: string[] = [];
  if (affId === null) missingParams.push("aff");
  if (campId === null) missingParams.push("camp");
  if (prodId === null) missingParams.push("prod");

  if (affId === null || campId === null || prodId === null) {
    return <InvalidCheckoutPage missingParams={missingParams} />;
  }

  return <CheckoutForm affId={affId} campId={campId} prodId={prodId} />;
}

type CheckoutFormProps = {
  affId: number;
  campId: number;
  prodId: number;
};

function CheckoutForm({ affId, campId, prodId }: CheckoutFormProps) {
  // Safe string versions for building reference IDs / PayPal custom_id
  const aff = String(affId);
  const camp = String(campId);
  const prod = String(prodId);

  const [product, setProduct] = useState<CheckoutProduct | null>(null);
  const [campaign, setCampaign] = useState<CheckoutCampaign | null>(null);
  const [campaignLoadError, setCampaignLoadError] = useState<string | null>(null);
  const [paypalSettings, setPaypalSettings] = useState<PaypalPublicSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [transactionId, setTransactionId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"paypal" | "card">("paypal");

  useEffect(() => {
    async function initCheckout() {
      setIsLoading(true);
      try {
        const [prodRes, settingsRes, campRes] = await Promise.all([
          fetch(`/api/backend/product/api/products/${prodId}`),
          fetch(`/api/backend/payment/api/settings/paypal/public`),
          fetch(`/api/backend/campaign/api/campaigns/${campId}`)
        ]);

        if (prodRes.ok) setProduct(await prodRes.json());
        if (settingsRes.ok) setPaypalSettings(await settingsRes.json());

        if (campRes.ok) {
          setCampaign(await campRes.json());
          setCampaignLoadError(null);
        } else {
          setCampaign(null);
          setCampaignLoadError("Campagne introuvable.");
        }
      } catch {
        toast.error("Erreur d'initialisation. Veuillez rafraîchir la page.");
      } finally {
        setIsLoading(false);
      }
    }
    initCheckout();
  }, [prodId, campId]);

  const recordFullTransaction = async (method: string, externalRef: string) => {
    if (!product) throw new Error("No product");

    // 1. Record Payment in our DB directly (backend will handle conversion asynchronously)
    const idempotencyKey = "pay-" + externalRef;
    const payRes = await fetch("/api/backend/payment/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey,
        affiliateId: affId,
        campaignId: campId,
        productId: prodId,
        conversionId: null,
        amount: product.price,
        currency: "USD",
        paymentMethod: method,
        gatewayReference: externalRef
      }),
    });

    if (!payRes.ok) throw new Error("Backend synchronization failed");
    return idempotencyKey.toUpperCase();
  };

  const recordFailedTransaction = async (method: string, reason: string, gatewayRef?: string) => {
    if (!product) return;
    try {
      const idempotencyKey = "fail-" + Date.now() + "-" + Math.random().toString(36).substring(2, 9);
      const res = await fetch("/api/backend/payment/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          affiliateId: affId,
          campaignId: campId,
          productId: prodId,
          conversionId: null,
          amount: product.price,
          currency: "USD",
          paymentMethod: method,
          gatewayReference: gatewayRef || reason.substring(0, 50)
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.error("Backend rejected failed transaction:", res.status, errText);
      }
    } catch (e) {
      console.error("Error recording failed transaction", e);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  if (!product) return <div className="min-h-screen flex items-center justify-center">Produit introuvable.</div>;

  if (campaignLoadError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-red-100 rounded-2xl p-6 shadow-sm">
          <h1 className="text-lg font-bold text-red-700">Erreur</h1>
          <p className="mt-2 text-sm text-gray-600">{campaignLoadError}</p>
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-red-100 rounded-2xl p-6 shadow-sm">
          <h1 className="text-lg font-bold text-red-700">Erreur</h1>
          <p className="mt-2 text-sm text-gray-600">Campagne introuvable.</p>
        </div>
      </div>
    );
  }

  function isExpiredByDate(endDate?: string | null) {
    if (!endDate) return false;
    const today = new Date().toISOString().slice(0, 10);
    return endDate < today;
  }

  function isScheduledByDate(startDate?: string | null) {
    if (!startDate) return false;
    const today = new Date().toISOString().slice(0, 10);
    return startDate > today;
  }

  const isCampaignExpired = isExpiredByDate(campaign.endDate);
  const isCampaignScheduled = isScheduledByDate(campaign.startDate);

  if (!campaign.active || isCampaignExpired || isCampaignScheduled) {
    const hasEndDate = typeof campaign.endDate === "string" && campaign.endDate.length > 0;
    const endDateLabel = hasEndDate ? ` (fin : ${campaign.endDate})` : "";
    
    let errorTitle = "Campagne inactive";
    let errorMessage = `Ce lien de checkout n'est plus valide. Veuillez contacter le vendeur.`;
    
    if (isCampaignExpired) {
      errorTitle = "Campagne expirée";
      errorMessage = `Ce lien de checkout n'est plus valide${endDateLabel}. Veuillez contacter le vendeur ou utiliser un nouveau lien.`;
    } else if (isCampaignScheduled) {
      errorTitle = "Campagne planifiée";
      errorMessage = `Cette campagne n'a pas encore débuté (date de début : ${campaign.startDate}).`;
    }

    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-red-100 rounded-2xl p-6 shadow-sm">
          <h1 className="text-lg font-bold text-red-700">{errorTitle}</h1>
          <div className="mt-3 rounded-xl bg-gray-50 border border-gray-200 p-3 text-sm text-gray-700 space-y-1">
            <p><span className="font-semibold">ID:</span> <span className="font-mono">{campaign.id}</span></p>
            <p><span className="font-semibold">Nom:</span> {campaign.name}</p>
            <p><span className="font-semibold">Description:</span> {campaign.description?.trim() || "Aucune description"}</p>
          </div>
          <p className="mt-2 text-sm text-gray-600">
            {errorMessage}
          </p>
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-sm max-w-md w-full text-center border border-gray-100">
          <div className="flex justify-center mb-6">
            <CheckCircle2 className="w-16 h-16 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Paiement réussi !</h2>
          <p className="text-gray-500 mb-6">Votre commande a été traitée. La transaction est maintenant visible dans le tableau de bord PayPal.</p>
          <div className="bg-gray-50 rounded-lg p-4 mb-6 text-sm text-gray-700 text-left">
            <div className="flex justify-between mb-2">
              <span>Montant payé :</span>
              <span className="font-bold">${product.price.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>ID de transaction :</span>
              <span className="font-mono text-xs text-gray-500 break-all ml-4">{transactionId}</span>
            </div>
          </div>
          <button className="w-full bg-blue-600 text-white px-4 py-3 rounded-lg font-medium cursor-pointer" onClick={() => window.close()}>
            Retour à la boutique
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 font-sans text-gray-900">
      {isProcessing && (
        <div className="fixed inset-0 bg-white/80 backdrop-blur-sm z-[9999999] flex flex-col items-center justify-center">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
          <h2 className="text-xl font-bold text-gray-900">Traitement en cours...</h2>
          <p className="text-gray-500 mt-2">Veuillez patienter, ne fermez pas cette page.</p>
        </div>
      )}
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 gap-8 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden relative">

        {/* Left panel — product summary */}
        <div className="bg-gray-50 p-8 border-r border-gray-100 flex flex-col justify-between">
          <div>
            <div className="inline-block px-3 py-1 bg-blue-100 text-blue-800 text-xs font-bold rounded-full mb-4 uppercase">
              {product.category || "Premium"}
            </div>
            <h1 className="text-2xl font-bold mb-2">{product.name}</h1>
            <p className="text-gray-500 text-sm mb-6">{product.description || "Paiement sécurisé pour votre produit numérique."}</p>
            <div className="flex justify-between items-center text-xl font-bold border-t border-gray-200 pt-4 mt-6">
              <span>Total</span>
              <span>${product.price.toFixed(2)}</span>
            </div>
          </div>
          <div className="mt-8 flex items-center gap-2 text-sm text-gray-500">
            <ShieldCheck className="w-5 h-5 text-green-500" /> Paiement sécurisé via PayPal
          </div>
        </div>

        {/* Right panel — payment */}
        <div className="p-8">
          <h2 className="text-xl font-bold mb-2">Paiement</h2>
          <p className="text-xs text-gray-400 mb-6">Choisissez votre méthode de paiement ci-dessous.</p>

          {paypalSettings?.clientId ? (
            <PaymentErrorBoundary
              key="paypal-provider"
              fallback={
                <div className="p-6 bg-red-50 text-red-800 rounded-2xl border border-red-100 space-y-3">
                  <h3 className="font-bold text-base">⚠️ Passerelle de paiement indisponible</h3>
                  <p className="text-sm text-red-600">
                    Impossible d&apos;initialiser les scripts de paiement. Vérifiez votre connexion ou les paramètres PayPal.
                  </p>
                </div>
              }
            >
              <PayPalScriptProvider options={{
                clientId: paypalSettings.clientId,
                currency: "USD",
                components: "buttons",
                commit: true,
                disableFunding: "venmo,paylater,credit",
              }}>
                <div className="space-y-4">
                  <div className="flex bg-gray-100 rounded-lg p-1 mb-6">
                    <button 
                      onClick={() => setPaymentMethod("paypal")} 
                      className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors ${paymentMethod === "paypal" ? "bg-white shadow text-gray-900" : "text-gray-500 hover:text-gray-700"}`}
                    >
                      PayPal
                    </button>
                    <button 
                      onClick={() => setPaymentMethod("card")} 
                      className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors ${paymentMethod === "card" ? "bg-white shadow text-gray-900" : "text-gray-500 hover:text-gray-700"}`}
                    >
                      Carte Bancaire
                    </button>
                  </div>

                  <div className={paymentMethod === "paypal" ? "block" : "hidden"}>
                    <PayPalButtons
                      fundingSource={FUNDING.PAYPAL}
                      style={{ layout: "vertical", shape: "rect", label: "pay", height: 44 }}
                      createOrder={() => {
                        const customId = JSON.stringify({ aff: affId, camp: campId, prod: prodId });
                        return createPaypalOrderViaBackend(product, `checkout-paypal-${aff}-${camp}-${prod}-${Date.now()}`, customId);
                      }}
                      onApprove={async (data, actions) => {
                        if (!actions.order) return;
                        setIsProcessing(true);
                        try {
                          const capture = await actions.order.capture();
                          const captureId = capture.purchase_units?.[0]?.payments?.captures?.[0]?.id || capture.id;
                          if (capture.status !== "COMPLETED") {
                            await recordFailedTransaction("PAYPAL_DECLINED", "Paiement refusé. Statut : " + capture.status, captureId);
                            toast.error("Paiement refusé. Veuillez réessayer.");
                            return;
                          }
                          if (!captureId) throw new Error("Transaction ID missing");
                          const txId = await recordFullTransaction("PAYPAL", captureId);
                          setTransactionId(txId);
                          setIsSuccess(true);
                          toast.success("Paiement PayPal capturé avec succès !");
                        } catch (err: unknown) {
                          await recordFailedTransaction("PAYPAL_DECLINED", getErrorMessage(err, "Refusé"));
                          if (isInstrumentDeclined(err)) {
                            toast.warning("Paiement refusé. Veuillez essayer une autre méthode.");
                            return actions.restart();
                          }
                          toast.error("Erreur lors du paiement PayPal.");
                        } finally {
                          setIsProcessing(false);
                        }
                      }}
                      onError={async (err) => {
                        await recordFailedTransaction("PAYPAL_FAILED", getErrorMessage(err, "Erreur PayPal"));
                        toast.error("Une erreur s'est produite lors du paiement PayPal.");
                        setIsProcessing(false);
                      }}
                    />
                  </div>

                  <div className={paymentMethod === "card" ? "block" : "hidden"}>
                    <PayPalCardButtonWrapper
                      product={product}
                      setIsProcessing={setIsProcessing}
                      recordFullTransaction={recordFullTransaction}
                      recordFailedTransaction={recordFailedTransaction}
                      setTransactionId={setTransactionId}
                      setIsSuccess={setIsSuccess}
                      prod={prod}
                      aff={aff}
                      camp={camp}
                    />
                  </div>
                </div>
              </PayPalScriptProvider>
            </PaymentErrorBoundary>
          ) : (
            <div className="p-4 bg-amber-50 text-amber-700 rounded-lg text-sm border border-amber-100">
              PayPal n&apos;est pas configuré. Veuillez ajouter votre identifiant client dans les paramètres du tableau de bord.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin" /></div>}>
      <CheckoutContent />
    </Suspense>
  );
}
