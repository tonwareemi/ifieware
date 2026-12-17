import { AlertCircle, Bell, CheckCircle2, X } from "lucide-react";
import type { Toast } from "../types";


export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-[100] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)] sm:max-w-xs">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border pointer-events-auto max-w-xs animate-in slide-in-from-right-4 ${
            t.type === "success"
              ? "bg-[#edf3e4] border-[#dbe4d0] text-[#3a5231]"
              : t.type === "error"
                ? "bg-[#fbeee8] border-[#ecd5ca] text-[#8c422f]"
                : "bg-card border-border text-foreground"
          }`}
        >
          {t.type === "success" && (
            <CheckCircle2 className="w-4 h-4 text-[#5f8060] flex-shrink-0" />
          )}
          {t.type === "error" && (
            <AlertCircle className="w-4 h-4 text-[#b4553f] flex-shrink-0" />
          )}
          {t.type === "info" && (
            <Bell className="w-4 h-4 text-primary flex-shrink-0" />
          )}
          <span className="text-sm font-medium flex-1">{t.message}</span>
          <button
            onClick={() => onDismiss(t.id)}
            className="text-current opacity-50 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

