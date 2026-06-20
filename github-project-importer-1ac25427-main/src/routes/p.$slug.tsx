import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  BedDouble, MapPin, Phone, ShoppingBag, Clock, ChevronRight,
  Plus, Minus, ShoppingCart, CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import {
  getPortalSede, crearPrereservaPublica, crearPedidoPublico,
  type PortalSede,
} from "@/lib/portal.functions";

const portalQuery = (slug: string) => queryOptions({
  queryKey: ["portal", slug],
  queryFn: () => getPortalSede({ data: { slug } }),
  staleTime: 30_000,
});

export const Route = createFileRoute("/p/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(portalQuery(params.slug)),
  head: ({ loaderData, params }) => {
    const name = loaderData?.sede.nombre ?? "Portal de reservas";
    const url = `https://nuvio-veltaf.lovable.app/p/${params.slug}`;
    return {
      meta: [
        { title: `${name} — Reservas y Pedidos` },
        { name: "description", content: `Reserva habitaciones y haz pedidos en línea en ${name}.` },
        { property: "og:title", content: `${name} — Nuvio-VelTaf` },
        { property: "og:description", content: `Reserva y pide desde tu celular en ${name}.` },
        { property: "og:url", content: url },
        { property: "og:type", content: "website" },
        { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1" },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: loaderData
        ? [{
            type: "application/ld+json",
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "LocalBusiness",
              name: loaderData.sede.nombre,
              url,
              ...(loaderData.sede.direccion ? { address: loaderData.sede.direccion } : {}),
              ...(loaderData.sede.telefono ? { telephone: loaderData.sede.telefono } : {}),
            }),
          }]
        : [],
    };
  },
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      <div>
        <h1 className="text-xl font-bold mb-2">Portal no disponible</h1>
        <p className="text-muted-foreground">No se pudo cargar el portal. Intenta de nuevo en unos minutos.</p>
      </div>
    </div>
  ),
  notFoundComponent: () => <div className="p-6 text-center">Sede no encontrada</div>,
  component: PortalPage,
});

function PortalPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(portalQuery(slug));
  const tipo = data.sede.tipo_negocio;
  const hasHotel = tipo === "hotel" || tipo === "mixto";
  const hasCatalogo = tipo === "catalogo" || tipo === "mixto";
  const initialTab: "hotel" | "catalogo" = hasHotel && data.habitaciones.length > 0 ? "hotel" : "catalogo";
  const [tab, setTab] = useState<"hotel" | "catalogo">(initialTab);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-background to-slate-100">
      {/* Hero */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-white/75 border-b border-border/50">
        <div className="max-w-md mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-primary to-primary-glow text-primary-foreground flex items-center justify-center font-bold text-lg shadow-lg shadow-primary/20">
              N
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base leading-tight truncate">{data.sede.nombre}</h1>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Reservas y pedidos en línea</p>
            </div>
          </div>
          {data.sede.mensaje && (
            <p className="mt-3 text-sm text-muted-foreground">{data.sede.mensaje}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
            {data.sede.direccion && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{data.sede.direccion}</span>}
            {data.sede.telefono && <a href={`tel:${data.sede.telefono}`} className="flex items-center gap-1 text-primary"><Phone className="h-3 w-3" />{data.sede.telefono}</a>}
          </div>
        </div>

        {hasHotel && hasCatalogo && (
          <div className="max-w-md mx-auto px-4 pb-3">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-muted/70">
              <button
                onClick={() => setTab("hotel")}
                className={`text-sm py-2 rounded-full font-medium transition-all ${tab === "hotel" ? "bg-white shadow-sm text-foreground" : "text-muted-foreground"}`}
              >Habitaciones</button>
              <button
                onClick={() => setTab("catalogo")}
                className={`text-sm py-2 rounded-full font-medium transition-all ${tab === "catalogo" ? "bg-white shadow-sm text-foreground" : "text-muted-foreground"}`}
              >Menú / Catálogo</button>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-md mx-auto px-4 py-6 pb-32 animate-fade-in">
        {tab === "hotel" ? <HotelView data={data} slug={slug} /> : <CatalogoView data={data} slug={slug} />}
      </main>

      <footer className="text-center text-[11px] text-muted-foreground pb-6">
        Tecnología <span className="font-semibold text-foreground">Nuvio-VelTaf</span>
      </footer>
    </div>
  );
}

/* ===================== HOTEL VIEW ===================== */
function HotelView({ data, slug }: { data: PortalSede; slug: string }) {
  const [selected, setSelected] = useState<{
    habitacion: PortalSede["habitaciones"][number];
    opcion: { id: string; nombre: string; precio: number; horas: number | null } | null;
  } | null>(null);

  if (data.habitaciones.length === 0) {
    return <EmptyState icon={BedDouble} title="Sin habitaciones disponibles" desc="Por ahora no hay habitaciones libres. Intenta más tarde." />;
  }

  return (
    <>
      <div className="grid gap-3">
        {data.habitaciones.map((h) => {
          const minPrecio = Math.min(
            Number(h.precio_base) || Infinity,
            ...h.modificadores.flatMap((m) => m.opciones.map((o) => Number(o.precio))),
          );
          const precioMostrar = isFinite(minPrecio) ? minPrecio : Number(h.precio_base);
          return (
            <button
              key={h.id}
              onClick={() => setSelected({ habitacion: h, opcion: null })}
              className="group text-left bg-white/70 backdrop-blur-xl border border-border/50 rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-emerald-500/15 to-teal-500/15 flex items-center justify-center text-emerald-700">
                  <BedDouble className="h-6 w-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Hab. {h.numero}</span>
                    <Badge variant="secondary" className="text-[10px] capitalize">{h.tipo.replace("_", " ")}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">Piso {h.piso} • Disponible ahora</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase text-muted-foreground">Desde</div>
                  <div className="font-bold text-primary">S/ {precioMostrar.toFixed(2)}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </button>
          );
        })}
      </div>

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <PrereservaForm
              slug={slug}
              habitacion={selected.habitacion}
              onClose={() => setSelected(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function PrereservaForm({
  slug, habitacion, onClose,
}: { slug: string; habitacion: PortalSede["habitaciones"][number]; onClose: () => void }) {
  const allOpciones = habitacion.modificadores.flatMap((m) => m.opciones.map((o) => ({ ...o, grupo: m.nombre })));
  const [opcion, setOpcion] = useState<typeof allOpciones[number] | null>(allOpciones[0] ?? null);
  const [nombre, setNombre] = useState("");
  const [dni, setDni] = useState("");
  const [tel, setTel] = useState("");
  const [notas, setNotas] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (sending) return;
    setSending(true);
    try {
      await crearPrereservaPublica({
        data: {
          slug, habitacion_id: habitacion.id,
          modificador_opcion_id: opcion?.id ?? null,
          cliente_nombre: nombre, cliente_dni: dni, cliente_telefono: tel, notas,
        },
      });
      setDone(true);
      toast.success("Pre-reserva enviada");
    } catch (e) {
      console.error("prereserva error", e);
      toast.error("No se pudo enviar. Intenta de nuevo.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="text-center py-8 space-y-4">
        <div className="mx-auto h-16 w-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        </div>
        <SheetHeader>
          <SheetTitle className="text-center">¡Pre-reserva enviada!</SheetTitle>
          <SheetDescription className="text-center">
            El hotel se contactará contigo al {tel} para confirmar tu Hab. {habitacion.numero}.
          </SheetDescription>
        </SheetHeader>
        <Button className="w-full rounded-full" onClick={onClose}>Listo</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SheetHeader>
        <SheetTitle>Pre-reservar Habitación {habitacion.numero}</SheetTitle>
        <SheetDescription>Elige un plan y completa tus datos. El hotel confirmará tu pedido.</SheetDescription>
      </SheetHeader>

      {allOpciones.length > 0 && (
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Plan / Tiempo</Label>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {allOpciones.map((o) => (
              <button
                key={o.id}
                onClick={() => setOpcion(o)}
                className={`rounded-xl border p-3 text-left transition-all ${opcion?.id === o.id ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border bg-white"}`}
              >
                <div className="text-[10px] uppercase text-muted-foreground">{o.grupo}</div>
                <div className="font-semibold text-sm">{o.nombre}</div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" />{o.horas ?? "—"}h</span>
                  <span className="font-bold text-primary">S/ {Number(o.precio).toFixed(2)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <Field label="Nombre completo *">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} placeholder="María Pérez" />
        </Field>
        <Field label="DNI / Documento">
          <Input value={dni} onChange={(e) => setDni(e.target.value)} maxLength={20} placeholder="12345678" />
        </Field>
        <Field label="Teléfono / WhatsApp *">
          <Input value={tel} onChange={(e) => setTel(e.target.value)} maxLength={20} placeholder="+51 999 999 999" />
        </Field>
        <Field label="Notas (opcional)">
          <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={300} rows={2} placeholder="Hora estimada de llegada..." />
        </Field>
      </div>

      <SheetFooter>
        <Button onClick={submit} disabled={sending} className="w-full rounded-full bg-gradient-to-r from-primary to-primary-glow shadow-lg shadow-primary/25">
          {sending ? "Enviando..." : "Enviar pre-reserva"}
        </Button>
      </SheetFooter>
    </div>
  );
}

/* ===================== CATALOGO VIEW ===================== */
function CatalogoView({ data, slug }: { data: PortalSede; slug: string }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [sheetOpen, setSheetOpen] = useState(false);

  const add = (id: string) => setCart((c) => ({ ...c, [id]: Math.min((c[id] ?? 0) + 1, 99) }));
  const sub = (id: string) => setCart((c) => {
    const next = Math.max((c[id] ?? 0) - 1, 0);
    const out = { ...c, [id]: next };
    if (next === 0) delete out[id];
    return out;
  });

  const total = useMemo(() => {
    return data.productos.reduce((sum, p) => sum + (cart[p.id] ?? 0) * Number(p.precio), 0);
  }, [cart, data.productos]);
  const totalItems = useMemo(() => Object.values(cart).reduce((a, b) => a + b, 0), [cart]);

  const byCat = useMemo(() => {
    const groups: Record<string, PortalSede["productos"]> = {};
    for (const p of data.productos) (groups[p.categoria] ??= []).push(p);
    return groups;
  }, [data.productos]);

  if (data.productos.length === 0) {
    return <EmptyState icon={ShoppingBag} title="Catálogo vacío" desc="Pronto agregaremos productos disponibles." />;
  }

  return (
    <>
      <div className="space-y-6">
        {Object.entries(byCat).map(([cat, items]) => (
          <section key={cat}>
            <h2 className="font-semibold capitalize mb-2 text-sm text-muted-foreground tracking-wide">{cat}</h2>
            <div className="space-y-2">
              {items.map((p) => {
                const qty = cart[p.id] ?? 0;
                return (
                  <div key={p.id} className="flex items-center gap-3 bg-white/70 backdrop-blur-xl border border-border/50 rounded-2xl p-3 shadow-sm">
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-amber-500/15 to-orange-500/15 flex items-center justify-center text-amber-700">
                      <ShoppingBag className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{p.nombre}</div>
                      <div className="text-xs text-primary font-semibold">S/ {Number(p.precio).toFixed(2)}</div>
                    </div>
                    {qty === 0 ? (
                      <Button size="sm" variant="outline" className="rounded-full" aria-label={`Agregar ${p.nombre}`} onClick={() => add(p.id)}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <Button size="icon" variant="outline" className="h-8 w-8 rounded-full" aria-label={`Quitar uno de ${p.nombre}`} onClick={() => sub(p.id)}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-6 text-center font-semibold text-sm">{qty}</span>
                        <Button size="icon" className="h-8 w-8 rounded-full" aria-label={`Agregar uno de ${p.nombre}`} onClick={() => add(p.id)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {totalItems > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 px-4 pb-4 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto">
            <Button
              onClick={() => setSheetOpen(true)}
              className="w-full h-14 rounded-2xl bg-gradient-to-r from-primary to-primary-glow shadow-2xl shadow-primary/30 text-base"
            >
              <ShoppingCart className="h-5 w-5 mr-2" />
              Ver pedido ({totalItems}) • S/ {total.toFixed(2)}
            </Button>
          </div>
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[90vh] overflow-y-auto">
          <PedidoForm
            slug={slug}
            items={Object.entries(cart).map(([id, qty]) => ({
              producto: data.productos.find((p) => p.id === id)!,
              cantidad: qty,
            })).filter((x) => x.producto)}
            total={total}
            onSuccess={() => { setCart({}); setSheetOpen(false); }}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}

function PedidoForm({
  slug, items, total, onSuccess,
}: {
  slug: string;
  items: Array<{ producto: PortalSede["productos"][number]; cantidad: number }>;
  total: number;
  onSuccess: () => void;
}) {
  const [nombre, setNombre] = useState("");
  const [tel, setTel] = useState("");
  const [notas, setNotas] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (sending) return;
    setSending(true);
    try {
      await crearPedidoPublico({
        data: {
          slug, cliente_nombre: nombre, cliente_telefono: tel, notas,
          items: items.map((i) => ({ producto_id: i.producto.id, cantidad: i.cantidad })),
        },
      });
      setDone(true);
      toast.success("Pedido enviado");
      setTimeout(onSuccess, 1500);
    } catch (e) {
      console.error("pedido error", e);
      toast.error("No se pudo enviar el pedido. Intenta de nuevo.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="text-center py-8 space-y-4">
        <div className="mx-auto h-16 w-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        </div>
        <h3 className="font-bold text-lg">¡Pedido recibido!</h3>
        <p className="text-sm text-muted-foreground">Te contactaremos al {tel} para confirmar.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SheetHeader>
        <SheetTitle>Confirmar pedido</SheetTitle>
        <SheetDescription>Revisa tu pedido y déjanos tus datos.</SheetDescription>
      </SheetHeader>

      <div className="rounded-xl border border-border bg-muted/30 divide-y divide-border">
        {items.map((it) => (
          <div key={it.producto.id} className="flex items-center justify-between p-3 text-sm">
            <div>
              <div className="font-medium">{it.producto.nombre}</div>
              <div className="text-xs text-muted-foreground">×{it.cantidad}</div>
            </div>
            <div className="font-semibold">S/ {(it.cantidad * Number(it.producto.precio)).toFixed(2)}</div>
          </div>
        ))}
        <div className="flex items-center justify-between p-3 bg-white">
          <span className="font-semibold">Total</span>
          <span className="font-bold text-primary">S/ {total.toFixed(2)}</span>
        </div>
      </div>

      <div className="space-y-3">
        <Field label="Nombre completo *">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
        </Field>
        <Field label="Teléfono / WhatsApp *">
          <Input value={tel} onChange={(e) => setTel(e.target.value)} maxLength={20} placeholder="+51 999 999 999" />
        </Field>
        <Field label="Notas (opcional)">
          <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={300} rows={2} />
        </Field>
      </div>

      <SheetFooter>
        <Button onClick={submit} disabled={sending} className="w-full rounded-full bg-gradient-to-r from-primary to-primary-glow shadow-lg shadow-primary/25">
          {sending ? "Enviando..." : "Enviar pedido"}
        </Button>
      </SheetFooter>
    </div>
  );
}

/* ===================== Helpers ===================== */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function EmptyState({ icon: Icon, title, desc }: { icon: typeof BedDouble; title: string; desc: string }) {
  return (
    <div className="text-center py-16">
      <div className="mx-auto h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-3">
        <Icon className="h-8 w-8 text-muted-foreground" />
      </div>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1">{desc}</p>
      <Link to="/" className="inline-block mt-4 text-xs text-primary underline">Volver a Nuvio-VelTaf</Link>
    </div>
  );
}
