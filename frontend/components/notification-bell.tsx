"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Check, CreditCard, Loader2, XCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Client } from "@stomp/stompjs";

type Notification = {
  id: string | number;
  title: string;
  message: string;
  status?: string;
  timestamp?: string;
  createdAt?: string;
};

type StoredNotification = Notification & {
  createdAt?: string;
};

const maxNotifications = 50;

function getWebSocketUrl() {
  if (process.env.NEXT_PUBLIC_PAYMENT_WS_URL) return process.env.NEXT_PUBLIC_PAYMENT_WS_URL;
  if (typeof window === "undefined") return "ws://localhost:8084/ws/notifications-native";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.hostname}:8084/ws/notifications-native`;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Fetch historical notifications
    async function fetchNotifications() {
      try {
        const response = await fetch("/api/backend/payment/api/notifications/admin");
        if (response.ok) {
          const data: StoredNotification[] = await response.json();
          setNotifications((current) => {
            // Merge fetched with current live to avoid overwriting live ones received during fetch
            const currentIds = new Set(current.map(n => n.id));
            const newFetched = data.map((n) => ({ ...n, timestamp: n.createdAt }))
                                   .filter(n => !currentIds.has(n.id));
            return [...current, ...newFetched].slice(0, maxNotifications);
          });
        }
      } catch (error) {
        console.error("Failed to fetch notifications:", error);
      }
    }

    const client = new Client({
      brokerURL: getWebSocketUrl(),
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: () => {
        // Keep silent by default (enable if you need deep debugging)
      },
      onConnect: () => {
        setConnected(true);
        void fetchNotifications();

        client.subscribe("/topic/payments", (message) => {
          try {
            const payload = JSON.parse(message.body) as {
              paymentId?: number | string;
              status?: string;
              message?: string;
              timestamp?: string;
              reason?: string;
            };

            const notification: Notification = {
              id: `${payload.paymentId ?? "event"}-${payload.timestamp ?? Date.now()}-${Math.random()}`,
              title: `Paiement #${payload.paymentId ?? ""}`,
              message: payload.message ?? payload.reason ?? "Notification de paiement reçue",
              status: payload.status,
              timestamp: payload.timestamp,
            };

            setNotifications((current) => [notification, ...current].slice(0, maxNotifications));
            setUnread((current) => current + 1);
            toast("Notification de paiement reçue", { description: notification.message });
          } catch {
            toast.error("Notification de paiement illisible");
          }
        });

        client.subscribe("/topic/admin/alerts", (message) => {
          try {
            const payload = JSON.parse(message.body) as {
              type?: string;
              paymentId?: number | string;
              reason?: string;
              timestamp?: string;
              message?: string;
              status?: string;
            };

            const notification: Notification = {
              id: `alert-${payload.paymentId ?? "event"}-${payload.timestamp ?? Date.now()}-${Math.random()}`,
              title: "Alerte de paiement",
              message: payload.message ?? payload.reason ?? "Alerte reçue",
              status: payload.status ?? payload.type,
              timestamp: payload.timestamp,
            };

            setNotifications((current) => [notification, ...current].slice(0, maxNotifications));
            setUnread((current) => current + 1);
            toast("Alerte de paiement reçue", { description: notification.message });
          } catch {
            toast.error("Alerte illisible");
          }
        });
      },
      onDisconnect: () => {
        setConnected(false);
      },
      onStompError: () => {
        setConnected(false);
      },
      onWebSocketClose: () => {
        setConnected(false);
      },
      onWebSocketError: () => {
        setConnected(false);
      },
    });

    client.activate();

    return () => {
      void client.deactivate();
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function toggleOpen() {
    setOpen((current) => !current);
    setUnread(0);
  }

  async function deleteNotification(id: string | number) {
    try {
      // If it's a number, it's a persisted notification
      if (typeof id === "number") {
        const response = await fetch(`/api/backend/payment/api/notifications/${id}`, {
          method: "DELETE",
        });
        if (!response.ok) throw new Error("Delete failed");
      }
      
      setNotifications((current) => current.filter((n) => n.id !== id));
      toast.success("Notification supprimée");
    } catch {
      toast.error("Impossible de supprimer la notification");
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button onClick={toggleOpen} className="relative flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900" title="Notifications">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-96 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Notifications</h2>
              <p className="text-xs text-gray-500">{connected ? "WebSocket connecté (live)" : "Connexion au service de paiement (connecting...)"}</p>
            </div>
            {connected ? <Check className="h-5 w-5 text-green-600" /> : <Loader2 className="h-5 w-5 animate-spin text-gray-400" />}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center text-gray-500">
                <CreditCard className="mb-2 h-8 w-8 opacity-50" />
                <p className="text-sm">Aucune notification de paiement pour le moment.</p>
              </div>
            ) : (
              notifications.map((notification) => (
                <div key={notification.id} className="group border-b border-gray-100 px-4 py-3 last:border-0 hover:bg-gray-50">
                  <div className="flex items-start gap-3">
                    <div className={`mt-1 rounded-md p-1.5 ${notification.status === "FAILED" || notification.status === "PAYMENT_FAILED" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
                      {notification.status === "FAILED" || notification.status === "PAYMENT_FAILED" ? <XCircle className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between">
                        <p className="text-sm font-semibold text-gray-900">{notification.title}</p>
                        <button 
                          onClick={() => deleteNotification(notification.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-600 transition"
                          title="Supprimer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-1 text-sm text-gray-600">{notification.message}</p>
                      {notification.timestamp && <p className="mt-1 text-xs text-gray-400">{new Date(notification.timestamp).toLocaleString()}</p>}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
