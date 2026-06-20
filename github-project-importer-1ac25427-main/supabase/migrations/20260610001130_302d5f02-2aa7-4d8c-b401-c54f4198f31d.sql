ALTER PUBLICATION supabase_realtime ADD TABLE public.tarifas;
ALTER PUBLICATION supabase_realtime ADD TABLE public.planes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.caja_turnos;
ALTER TABLE public.tarifas REPLICA IDENTITY FULL;
ALTER TABLE public.planes REPLICA IDENTITY FULL;
ALTER TABLE public.caja_turnos REPLICA IDENTITY FULL;