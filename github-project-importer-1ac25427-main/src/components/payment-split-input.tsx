// Reutilizable: captura uno o más métodos de pago (pago dividido) y un descuento opcional.
// Backwards compatible: si solo se ingresa un método, equivale al flujo single-método.
import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, Wallet, BadgePercent } from "lucide-react";

export type Metodo = "efectivo" | "yape" | "plin" | "tarjeta" | "transferencia";

export interface PagoLinea {
  metodo: Metodo | "";
  monto: number;
  referencia?: string | null;
}

interface Props {
  /** Total bruto a cobrar (antes de descuento). */
  totalBruto: number;
  /** Pagos actuales. */
  pagos: PagoLinea[];
  onPagosChange: (p: PagoLinea[]) => void;
  /** Descuento opcional en S/ (fijo). */
  descuento: number;
  onDescuentoChange: (n: number) => void;
  /** Permite ocultar el campo de descuento. */
  hideDescuento?: boolean;
  /** Label personalizado (default: "Métodos de pago"). */
  label?: string;
}

const METODO_LABEL: Record<Metodo, string> = {
  efectivo: "Efectivo",
  yape: "Yape",
  plin: "Plin",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export function PaymentSplitInput({
  totalBruto, pagos, onPagosChange, descuento, onDescuentoChange,
  hideDescuento, label = "Métodos de pago",
}: Props) {
  const totalNeto = Math.max(0, Number(totalBruto || 0) - Number(descuento || 0));
  const totalPagado = pagos.reduce((s, p) => s + Number(p.monto || 0), 0);
  const restante = Math.round((totalNeto - totalPagado) * 100) / 100;
  const exacto = Math.abs(restante) < 0.01;

  const usados = new Set(pagos.map(p => p.metodo).filter(Boolean));
  const disponibles = (Object.keys(METODO_LABEL) as Metodo[]).filter(m => !usados.has(m));

  // Si no hay líneas y hay total > 0, agregar una vacía automáticamente.
  useEffect(() => {
    if (!pagos.length && totalNeto > 0) {
      onPagosChange([{ metodo: "", monto: totalNeto, referencia: null }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalNeto]);

  const update = (i: number, patch: Partial<PagoLinea>) =>
    onPagosChange(pagos.map((p, idx) => idx === i ? { ...p, ...patch } : p));
  const remove = (i: number) =>
    onPagosChange(pagos.filter((_, idx) => idx !== i));
  const addLinea = () => {
    const next: Metodo | "" = disponibles[0] ?? "";
    onPagosChange([...pagos, { metodo: next, monto: Math.max(0, restante), referencia: null }]);
  };
  const ajustarRestante = (i: number) =>
    update(i, { monto: Math.max(0, Number(pagos[i].monto || 0) + restante) });

  return (
    <div className="space-y-3 rounded-lg border p-3 bg-muted/20">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1.5 text-sm font-semibold">
          <Wallet className="h-4 w-4" /> {label}
        </Label>
        <span className="text-xs text-muted-foreground">
          Total a cobrar: <strong>S/ {totalNeto.toFixed(2)}</strong>
        </span>
      </div>

      {!hideDescuento && (
        <div className="grid grid-cols-[1fr_120px] gap-2 items-end">
          <Label className="text-xs flex items-center gap-1 text-muted-foreground">
            <BadgePercent className="h-3.5 w-3.5" /> Descuento (S/)
          </Label>
          <Input type="number" step="0.10" min={0} max={totalBruto}
            value={descuento || ""}
            placeholder="0.00"
            onChange={(e) => onDescuentoChange(Math.max(0, Math.min(totalBruto, Number(e.target.value) || 0)))} />
        </div>
      )}

      <div className="space-y-2">
        {pagos.map((p, i) => (
          <div key={i} className="grid grid-cols-[140px_1fr_36px] gap-2 items-end">
            <div>
              <Label className="text-[10px] uppercase">Método</Label>
              <Select value={p.metodo || ""} onValueChange={(v) => update(i, { metodo: v as Metodo })}>
                <SelectTrigger className="h-9"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(METODO_LABEL) as Metodo[])
                    .filter(m => m === p.metodo || !usados.has(m))
                    .map(m => (
                      <SelectItem key={m} value={m}>{METODO_LABEL[m]}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] uppercase">Monto (S/)</Label>
              <div className="flex gap-1">
                <Input type="number" step="0.10" min={0}
                  value={p.monto || ""}
                  onChange={(e) => update(i, { monto: Math.max(0, Number(e.target.value) || 0) })} />
                {!exacto && i === pagos.length - 1 && (
                  <Button type="button" size="sm" variant="outline" className="shrink-0 text-xs px-2"
                    onClick={() => ajustarRestante(i)} title="Ajustar al restante">
                    +{restante.toFixed(2)}
                  </Button>
                )}
              </div>
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)}
              disabled={pagos.length <= 1}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <Button type="button" variant="outline" size="sm"
          disabled={!disponibles.length}
          onClick={addLinea}>
          <Plus className="h-4 w-4" /> Agregar método
        </Button>
        <div className={`text-xs font-mono ${exacto ? "text-emerald-600" : "text-destructive"}`}>
          {exacto
            ? "✓ Pago cuadrado"
            : restante > 0
              ? `Falta S/ ${restante.toFixed(2)}`
              : `Excede en S/ ${Math.abs(restante).toFixed(2)}`}
        </div>
      </div>
    </div>
  );
}

/** Devuelve el método "dominante" (mayor monto) para guardar en columnas legacy metodo_pago. */
export function metodoDominante(pagos: PagoLinea[]): Metodo {
  const validos = pagos.filter(p => p.metodo && p.monto > 0) as { metodo: Metodo; monto: number }[];
  if (!validos.length) return "efectivo";
  const sorted = [...validos].sort((a, b) => b.monto - a.monto);
  return sorted[0].metodo;
}

export function isPagoCuadrado(pagos: PagoLinea[], totalNeto: number): boolean {
  const t = pagos.reduce((s, p) => s + Number(p.monto || 0), 0);
  return Math.abs(t - totalNeto) < 0.01 && pagos.every(p => !!p.metodo && p.monto > 0);
}
