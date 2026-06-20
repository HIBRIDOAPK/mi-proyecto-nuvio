CREATE INDEX IF NOT EXISTS idx_caja_turnos_sede_apertura ON public.caja_turnos (sede_id, fecha_apertura DESC);
CREATE INDEX IF NOT EXISTS idx_caja_turnos_sede_abierto ON public.caja_turnos (sede_id) WHERE estado = 'abierto';
CREATE INDEX IF NOT EXISTS idx_caja_gastos_turno ON public.caja_gastos (turno_id);
CREATE INDEX IF NOT EXISTS idx_caja_gastos_sede_created ON public.caja_gastos (sede_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuario_created ON public.auditoria (usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_estadias_sede_checkin ON public.estadias (sede_id, check_in DESC);
CREATE INDEX IF NOT EXISTS idx_ventas_sede_fecha ON public.ventas (sede_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_habitaciones_sede_estado ON public.habitaciones (sede_id, estado);
CREATE INDEX IF NOT EXISTS idx_reservas_sede_fecha ON public.reservas (sede_id, fecha DESC);