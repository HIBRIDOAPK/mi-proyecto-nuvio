
CREATE POLICY "empresa_logos_read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'empresa-logos');
CREATE POLICY "empresa_logos_insert_admin" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'empresa-logos' AND public.is_admin(auth.uid()));
CREATE POLICY "empresa_logos_update_admin" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'empresa-logos' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'empresa-logos' AND public.is_admin(auth.uid()));
CREATE POLICY "empresa_logos_delete_admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'empresa-logos' AND public.is_admin(auth.uid()));
