import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/account.functions";

export function EliminarCuentaTab() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const deleteAccountFn = useServerFn(deleteMyAccount);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const canConfirm = confirmText.trim().toUpperCase() === "ELIMINAR";

  const handleDelete = async () => {
    if (!canConfirm || loading) return;
    setLoading(true);
    try {
      await deleteAccountFn();
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      toast.success("Tu cuenta ha sido eliminada.");
      navigate({ to: "/", replace: true });
    } catch (e: any) {
      toast.error(e?.message ?? "No se pudo eliminar la cuenta.");
      setLoading(false);
    }
  };

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="h-5 w-5" /> Zona de peligro
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <h3 className="font-semibold">Eliminar cuenta</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Esta acción es <strong>irreversible</strong>. Se borrará tu perfil, tus sedes
            y todos los datos asociados a tu negocio (habitaciones, productos, ventas,
            reservas, configuraciones e impresoras). Esta acción no se puede deshacer.
          </p>
        </div>
        <Button variant="destructive" onClick={() => { setConfirmText(""); setOpen(true); }}>
          <Trash2 className="h-4 w-4 mr-2" /> Eliminar mi cuenta
        </Button>
      </CardContent>

      <AlertDialog open={open} onOpenChange={(v) => { if (!loading) setOpen(v); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Estás seguro de que deseas eliminar tu cuenta?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción es irreversible y borrará todos los datos de tu negocio.
              Para confirmar, escribe <strong>ELIMINAR</strong> en el campo de abajo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="confirm-eliminar">Escribe ELIMINAR para confirmar</Label>
            <Input
              id="confirm-eliminar"
              autoComplete="off"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="ELIMINAR"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete(); }}
              disabled={!canConfirm || loading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Eliminando…</> : "Eliminar definitivamente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
