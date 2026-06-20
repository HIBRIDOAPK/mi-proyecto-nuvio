
ALTER TABLE public.reservas DROP CONSTRAINT reservas_usuario_id_fkey,
  ADD CONSTRAINT reservas_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.estadias DROP CONSTRAINT estadias_usuario_id_fkey,
  ADD CONSTRAINT estadias_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.inventario_movimientos DROP CONSTRAINT inventario_movimientos_usuario_id_fkey,
  ADD CONSTRAINT inventario_movimientos_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.ventas DROP CONSTRAINT ventas_usuario_id_fkey,
  ADD CONSTRAINT ventas_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.ventas DROP CONSTRAINT ventas_anulado_por_fkey,
  ADD CONSTRAINT ventas_anulado_por_fkey FOREIGN KEY (anulado_por) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.caja DROP CONSTRAINT caja_usuario_id_fkey,
  ADD CONSTRAINT caja_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.limpiezas DROP CONSTRAINT limpiezas_responsable_id_fkey,
  ADD CONSTRAINT limpiezas_responsable_id_fkey FOREIGN KEY (responsable_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.mantenimientos DROP CONSTRAINT mantenimientos_responsable_id_fkey,
  ADD CONSTRAINT mantenimientos_responsable_id_fkey FOREIGN KEY (responsable_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.auditoria DROP CONSTRAINT auditoria_usuario_id_fkey,
  ADD CONSTRAINT auditoria_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.caja_turnos DROP CONSTRAINT caja_turnos_usuario_id_fkey,
  ADD CONSTRAINT caja_turnos_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.caja_gastos DROP CONSTRAINT caja_gastos_created_by_fkey,
  ADD CONSTRAINT caja_gastos_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
