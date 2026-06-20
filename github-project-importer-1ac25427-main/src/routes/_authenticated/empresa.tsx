import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Building2, Upload, Save } from "lucide-react";
import { useEmpresa, invalidateEmpresaCache } from "@/lib/empresa";
import { registrarAuditoria } from "@/lib/turnos";

export const Route = createFileRoute("/_authenticated/empresa")({
  head: () => ({ meta: [{ title: "Empresa — Nuvio-VelTaf" }] }),
  component: EmpresaPage,
});

const MONEDAS = ["PEN", "USD", "EUR", "COP", "MXN", "ARS", "CLP", "BOB"];
const ZONAS = ["America/Lima", "America/Bogota", "America/Mexico_City", "America/Buenos_Aires", "America/Santiago"];

function EmpresaPage() {
  const { empresa, refresh } = useEmpresa();
  const [form, setForm] = useState({
    razon_social: "", nombre_comercial: "", ruc: "", direccion: "",
    telefono: "", correo: "", sitio_web: "", logo_url: "",
    moneda: "PEN", zona_horaria: "America/Lima",
  });
  const [saving, setSaving] = useState(false);
  const [logoSigned, setLogoSigned] = useState<string | null>(null);

  useEffect(() => {
    if (empresa) {
      setForm({
        razon_social: empresa.razon_social ?? "",
        nombre_comercial: empresa.nombre_comercial ?? "",
        ruc: empresa.ruc ?? "",
        direccion: empresa.direccion ?? "",
        telefono: empresa.telefono ?? "",
        correo: empresa.correo ?? "",
        sitio_web: empresa.sitio_web ?? "",
        logo_url: empresa.logo_url ?? "",
        moneda: empresa.moneda ?? "PEN",
        zona_horaria: empresa.zona_horaria ?? "America/Lima",
      });
    }
  }, [empresa]);

  useEffect(() => {
    (async () => {
      if (!form.logo_url) return setLogoSigned(null);
      const { data } = await supabase.storage.from("empresa-logos").createSignedUrl(form.logo_url, 600);
      setLogoSigned(data?.signedUrl ?? null);
    })();
  }, [form.logo_url]);

  const subirLogo = async (file: File) => {
    const ext = file.name.split(".").pop() || "png";
    const path = `logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("empresa-logos").upload(path, file, { upsert: true });
    if (error) return toast.error(error.message);
    setForm((f) => ({ ...f, logo_url: path }));
    toast.success("Logo subido");
  };

  const guardar = async () => {
    if (!form.razon_social.trim()) return toast.error("Razón social requerida");
    setSaving(true);
    try {
      if (empresa) {
        const { error } = await supabase.from("empresa" as never).update(form as never).eq("id", empresa.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("empresa" as never).insert(form as never);
        if (error) throw error;
      }
      await registrarAuditoria("empresa_actualizar", "empresa", empresa?.id ?? "nueva", form);
      invalidateEmpresaCache();
      await refresh();
      toast.success("Datos guardados");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const upd = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><Building2 className="h-7 w-7" /> Empresa</h1>
        <p className="text-muted-foreground">Datos fiscales y de marca. Se imprimen automáticamente en todos los tickets.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Identificación</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2"><Label>Razón social *</Label><Input value={form.razon_social} onChange={(e) => upd("razon_social", e.target.value)} /></div>
            <div className="space-y-2"><Label>Nombre comercial</Label><Input value={form.nombre_comercial} onChange={(e) => upd("nombre_comercial", e.target.value)} /></div>
            <div className="space-y-2"><Label>RUC / Tax ID</Label><Input value={form.ruc} onChange={(e) => upd("ruc", e.target.value)} /></div>
            <div className="space-y-2"><Label>Dirección</Label><Input value={form.direccion} onChange={(e) => upd("direccion", e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Teléfono</Label><Input value={form.telefono} onChange={(e) => upd("telefono", e.target.value)} /></div>
              <div className="space-y-2"><Label>Correo</Label><Input value={form.correo} onChange={(e) => upd("correo", e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label>Sitio web</Label><Input value={form.sitio_web} onChange={(e) => upd("sitio_web", e.target.value)} placeholder="https://" /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Marca & región</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label>Logo</Label>
              <div className="flex items-center gap-3">
                {logoSigned ? (
                  <img src={logoSigned} alt="logo" className="h-16 w-16 object-contain border rounded bg-white p-1" />
                ) : (
                  <div className="h-16 w-16 border rounded bg-muted flex items-center justify-center text-xs text-muted-foreground">sin logo</div>
                )}
                <label className="cursor-pointer">
                  <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && subirLogo(e.target.files[0])} />
                  <Button asChild variant="outline" size="sm"><span><Upload className="h-4 w-4 mr-1" /> Subir logo</span></Button>
                </label>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Moneda</Label>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.moneda} onChange={(e) => upd("moneda", e.target.value)}>
                  {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Zona horaria</Label>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.zona_horaria} onChange={(e) => upd("zona_horaria", e.target.value)}>
                  {ZONAS.map((z) => <option key={z} value={z}>{z}</option>)}
                </select>
              </div>
            </div>

            <div className="pt-4 border-t">
              <Label className="text-xs text-muted-foreground">Vista previa del ticket</Label>
              <div className="mt-2 p-3 bg-white text-black border rounded font-mono text-xs leading-tight">
                {logoSigned && <div className="text-center mb-1"><img src={logoSigned} alt="" className="inline-block max-h-10" /></div>}
                <div className="text-center font-bold">{(form.nombre_comercial || form.razon_social || "MI EMPRESA").toUpperCase()}</div>
                {form.razon_social && form.nombre_comercial && form.razon_social !== form.nombre_comercial && <div className="text-center">{form.razon_social}</div>}
                {form.ruc && <div className="text-center">RUC: {form.ruc}</div>}
                {form.direccion && <div className="text-center">{form.direccion}</div>}
                <div className="text-center">—————————————</div>
                <div className="text-center font-bold">COMPROBANTE DE VENTA</div>
                <div className="text-center">{new Date().toLocaleString("es-PE")}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button onClick={guardar} disabled={saving} size="lg"><Save className="h-4 w-4 mr-1" /> Guardar</Button>
      </div>
    </div>
  );
}
