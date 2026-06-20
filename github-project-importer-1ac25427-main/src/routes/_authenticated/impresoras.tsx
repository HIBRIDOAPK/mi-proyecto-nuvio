import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Printer, Plus, Pencil, Trash2, TestTube2, Inbox, Star } from "lucide-react";
import { registrarAuditoria } from "@/lib/turnos";
import { PrintService, type CutCommand } from "@/lib/qz-print-service";
import { useEmpresa } from "@/lib/empresa";

export const Route = createFileRoute("/_authenticated/impresoras")({
  head: () => ({ meta: [{ title: "Impresoras — Nuvio-VelTaf" }] }),
  component: ImpresorasPage,
});

type Interfaz = "navegador" | "ethernet";
interface Impresora {
  id: string;
  sede_id: string | null;
  nombre: string;
  interfaz: Interfaz;
  ip: string | null;
  puerto: number;
  activa: boolean;
  ultima_prueba: string | null;
  ultimo_estado: string | null;
  ultimo_error: string | null;
  es_principal: boolean;
  comando_corte: CutCommand;
  soporta_gaveta: boolean;
}

const TIPOS: { value: Interfaz; label: string }[] = [
  { value: "navegador", label: "Navegador (window.print)" },
  { value: "ethernet", label: "Ethernet / QZ Tray (ESC/POS)" },
];

const CORTES: { value: CutCommand; label: string }[] = [
  { value: "GS_V_A_0", label: "GS V A 0 (1D 56 41 00) — Epson / XPrinter / Rongta" },
  { value: "ESC_i", label: "ESC i (1B 69) — Compatibilidad antiguos" },
];

function ImpresorasPage() {
  const { empresa } = useEmpresa();
  const [sedes, setSedes] = useState<{ id: string; nombre: string }[]>([]);
  const [sedeId, setSedeId] = useState("");
  const [items, setItems] = useState<Impresora[]>([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Impresora | null>(null);

  const [nombre, setNombre] = useState("");
  const [interfaz, setInterfaz] = useState<Interfaz>("ethernet");
  const [ip, setIp] = useState("192.168.18.100");
  const [puerto, setPuerto] = useState("9100");
  const [esPrincipal, setEsPrincipal] = useState(false);
  const [comandoCorte, setComandoCorte] = useState<CutCommand>("GS_V_A_0");
  const [soportaGaveta, setSoportaGaveta] = useState(true);

  const [qzReady, setQzReady] = useState(false);
  const [qzError, setQzError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    PrintService.init().then((ok) => {
      if (cancel) return;
      setQzReady(ok);
      if (!ok) setQzError(PrintService.lastError() ?? "QZ Tray no disponible");
    });
    return () => { cancel = true; };
  }, []);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const list = (data ?? []) as { id: string; nombre: string }[];
      setSedes(list);
      if (list.length === 1) setSedeId(list[0].id);
    });
  }, []);

  const load = async (sid: string) => {
    if (!sid) return setItems([]);
    const { data } = await supabase.from("impresoras").select("*").eq("sede_id", sid).order("nombre");
    setItems((data ?? []) as unknown as Impresora[]);
  };
  useEffect(() => { load(sedeId); }, [sedeId]);

  const openNew = () => {
    setEdit(null); setNombre(""); setInterfaz("ethernet");
    setIp("192.168.18.100"); setPuerto("9100");
    setEsPrincipal(false); setComandoCorte("GS_V_A_0"); setSoportaGaveta(true);
    setOpen(true);
  };
  const openEdit = (p: Impresora) => {
    setEdit(p); setNombre(p.nombre); setInterfaz(p.interfaz);
    setIp(p.ip ?? ""); setPuerto(String(p.puerto ?? 9100));
    setEsPrincipal(!!p.es_principal); setComandoCorte(p.comando_corte ?? "GS_V_A_0");
    setSoportaGaveta(p.soporta_gaveta ?? true);
    setOpen(true);
  };

  const guardar = async () => {
    if (!nombre.trim()) return toast.error("Nombre requerido");
    const payload = {
      sede_id: sedeId, nombre: nombre.trim(), interfaz,
      ip: ip.trim() || null, puerto: parseInt(puerto, 10) || 9100, activa: true,
      es_principal: esPrincipal, comando_corte: comandoCorte, soporta_gaveta: soportaGaveta,
    };
    // si va a ser principal, desmarcar las demás de la misma sede
    if (esPrincipal) {
      await supabase.from("impresoras")
        .update({ es_principal: false } as never)
        .eq("sede_id", sedeId)
        .neq("id", edit?.id ?? "00000000-0000-0000-0000-000000000000");
    }
    if (edit) {
      const { error } = await supabase.from("impresoras").update(payload as never).eq("id", edit.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("impresoras").insert(payload as never);
      if (error) return toast.error(error.message);
    }
    setOpen(false); load(sedeId);
    toast.success("Impresora guardada");
  };

  const eliminar = async (id: string) => {
    if (!confirm("¿Eliminar esta impresora?")) return;
    const { error } = await supabase.from("impresoras").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load(sedeId);
  };

  const probar = async (p: Impresora) => {
    let estado = "ok";
    let errorMsg: string | null = null;
    let metodo: "qztray" | "fallback" | "navegador" = "navegador";

    if (p.interfaz === "ethernet") {
      const res = await PrintService.printTest(p.nombre, empresa, { cut: p.comando_corte });
      estado = res.ok ? "ok" : "error";
      errorMsg = res.error ?? null;
      metodo = res.metodo;
      if (res.ok) toast.success(`Ticket enviado vía ${res.metodo === "qztray" ? "QZ Tray" : "navegador"}`);
      else toast.error(errorMsg ?? "Fallo al imprimir");
    } else {
      const win = window.open("", "_blank", "width=320,height=480");
      if (!win) { estado = "error"; errorMsg = "Popup bloqueado"; toast.error("Habilita popups"); }
      else {
        win.document.write(`<html><head><title>Prueba</title><style>@page{size:80mm auto;margin:4mm}body{font-family:monospace;font-size:12px;width:72mm}</style></head><body>
<h3 style="text-align:center">${empresa?.razon_social ?? "NUVIO VELTAF"}</h3>
${empresa?.ruc ? `<p style="text-align:center">RUC: ${empresa.ruc}</p>` : ""}
<hr><p>Impresora: ${p.nombre}</p><p>${new Date().toLocaleString("es-PE")}</p>
<hr><p style="text-align:center">Ticket de prueba 80mm</p>
<script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500);}</script>
</body></html>`); win.document.close();
        toast.success("Ticket enviado al navegador");
      }
    }
    await supabase.from("impresoras").update({
      ultima_prueba: new Date().toISOString(), ultimo_estado: estado, ultimo_error: errorMsg,
    } as never).eq("id", p.id);
    await registrarAuditoria("impresora_prueba", "impresoras", p.id, { interfaz: p.interfaz, estado, error: errorMsg, metodo });
    load(sedeId);
  };

  const abrirGaveta = async (p: Impresora) => {
    const ok = await PrintService.openCashDrawer(p.nombre);
    await registrarAuditoria("impresora_gaveta", "impresoras", p.id, { ok, error: ok ? null : PrintService.lastError() });
    if (ok) toast.success("Pulso enviado a la gaveta");
    else toast.error(PrintService.lastError() ?? "No se pudo abrir la gaveta. Verifica QZ Tray.");
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Printer className="h-7 w-7" /> Impresoras térmicas</h1>
          <p className="text-muted-foreground">QZ Tray + ESC/POS para impresión directa silenciosa, corte automático y apertura de gaveta.</p>
        </div>
        <Button onClick={openNew} disabled={!sedeId}><Plus className="h-4 w-4 mr-2" /> Nueva impresora</Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><Inbox className="h-5 w-5" /> Estado del agente</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              QZ Tray debe estar instalado y ejecutándose en la PC de la caja (https://qz.io).
            </p>
          </div>
          <Badge variant={qzReady ? "default" : "secondary"} className="text-xs whitespace-nowrap">
            QZ Tray: {qzReady ? "Conectado vía WebSocket" : "No detectado"}
            {!qzReady && qzError ? ` · ${qzError.slice(0, 50)}` : ""}
          </Badge>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader><CardTitle>Sede</CardTitle></CardHeader>
        <CardContent>
          <Select value={sedeId} onValueChange={setSedeId}>
            <SelectTrigger className="max-w-sm"><SelectValue placeholder="Seleccionar sede" /></SelectTrigger>
            <SelectContent>{sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}</SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Impresoras</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Conexión</TableHead>
              <TableHead>IP : Puerto</TableHead>
              <TableHead>Corte</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Última prueba</TableHead>
              <TableHead></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {items.length === 0 && (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Sin impresoras configuradas</TableCell></TableRow>
              )}
              {items.map((p) => {
                const estadoColor =
                  p.ultimo_estado === "ok" ? "default"
                  : p.ultimo_estado === "error" ? "destructive"
                  : "secondary";
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {p.nombre}
                        {p.es_principal && <Badge variant="default" className="text-[10px] gap-1"><Star className="h-3 w-3" />CAJA</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="capitalize text-xs">
                      {p.interfaz === "ethernet" ? "Ethernet (QZ Tray)" : "Navegador"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {p.interfaz === "ethernet" ? `${p.ip ?? "—"} : ${p.puerto}` : "—"}
                    </TableCell>
                    <TableCell className="text-xs">{p.comando_corte === "ESC_i" ? "ESC i" : "GS V A 0"}</TableCell>
                    <TableCell>
                      {p.ultimo_estado ? (
                        <Badge variant={estadoColor as never} className="text-xs">{p.ultimo_estado}</Badge>
                      ) : <span className="text-xs text-muted-foreground">—</span>}
                      {p.ultimo_error && (
                        <div className="text-[10px] text-muted-foreground mt-1 max-w-[180px] truncate" title={p.ultimo_error}>
                          {p.ultimo_error}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {p.ultima_prueba ? new Date(p.ultima_prueba).toLocaleString("es-PE") : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-1 justify-end">
                        <Button size="sm" variant="outline" onClick={() => probar(p)} title="Ticket de prueba">
                          <TestTube2 className="h-4 w-4 mr-1" /> Prueba
                        </Button>
                        {p.soporta_gaveta && (
                          <Button size="sm" variant="outline" onClick={() => abrirGaveta(p)} title="Abrir gaveta">
                            <Inbox className="h-4 w-4 mr-1" /> Gaveta
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => eliminar(p.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{edit ? "Editar" : "Nueva"} impresora</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2"><Label>Nombre (tal como aparece en Windows)</Label>
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="XPrinter XP-80C" /></div>
            <div className="space-y-2">
              <Label>Conexión</Label>
              <Select value={interfaz} onValueChange={(v) => setInterfaz(v as Interfaz)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {interfaz === "ethernet" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label>IP</Label><Input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.18.100" /></div>
                <div className="space-y-2"><Label>Puerto</Label><Input value={puerto} onChange={(e) => setPuerto(e.target.value)} /></div>
              </div>
            )}
            <div className="space-y-2">
              <Label>Comando de corte</Label>
              <Select value={comandoCorte} onValueChange={(v) => setComandoCorte(v as CutCommand)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CORTES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div><Label>Impresora principal (CAJA)</Label>
                <p className="text-xs text-muted-foreground">Se usará por defecto al imprimir desde Ventas.</p></div>
              <Switch checked={esPrincipal} onCheckedChange={setEsPrincipal} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div><Label>Soporta gaveta</Label>
                <p className="text-xs text-muted-foreground">Permite enviar pulso ESC/POS al cajón de dinero.</p></div>
              <Switch checked={soportaGaveta} onCheckedChange={setSoportaGaveta} />
            </div>
          </div>
          <DialogFooter><Button onClick={guardar}>Guardar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
