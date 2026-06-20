
-- Relax huespedes RLS so any authenticated staff member with a sede can manage guests.
-- Previous SELECT/UPDATE required a pre-existing estadia, which broke check-in flow
-- (insert huesped -> select -> then create estadia).

DROP POLICY IF EXISTS staff_select_huespedes ON public.huespedes;
DROP POLICY IF EXISTS staff_update_huespedes ON public.huespedes;
DROP POLICY IF EXISTS staff_insert_huespedes ON public.huespedes;
DROP POLICY IF EXISTS huespedes_admin_manage ON public.huespedes;

-- SELECT: any staff with sede assignment (or super_admin) can read guests
CREATE POLICY staff_select_huespedes ON public.huespedes
  FOR SELECT TO authenticated
  USING (is_super_admin(auth.uid()) OR (is_staff(auth.uid()) AND user_has_any_sede(auth.uid())));

-- INSERT: any staff with sede assignment can create guests
CREATE POLICY staff_insert_huespedes ON public.huespedes
  FOR INSERT TO authenticated
  WITH CHECK (is_super_admin(auth.uid()) OR (is_staff(auth.uid()) AND user_has_any_sede(auth.uid())));

-- UPDATE: any staff with sede assignment can update guests
CREATE POLICY staff_update_huespedes ON public.huespedes
  FOR UPDATE TO authenticated
  USING (is_super_admin(auth.uid()) OR (is_staff(auth.uid()) AND user_has_any_sede(auth.uid())))
  WITH CHECK (is_super_admin(auth.uid()) OR (is_staff(auth.uid()) AND user_has_any_sede(auth.uid())));

-- DELETE: only admins
CREATE POLICY admin_delete_huespedes ON public.huespedes
  FOR DELETE TO authenticated
  USING (is_admin(auth.uid()));
