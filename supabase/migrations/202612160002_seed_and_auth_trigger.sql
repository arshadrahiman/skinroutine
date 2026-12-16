-- Seed & Auto-Provisioning Function for New Users
-- Automatically seeds default skincare products, routine templates, steps,
-- programme enrolment, and notification preferences on user signup.

create or replace function public.seed_user_skinroutine(target_user_id uuid, target_name text default 'Arshad')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p_cleanser uuid;
  p_radiance uuid;
  p_345 uuid;
  p_azelaic uuid;
  p_tret uuid;
  p_spf uuid;
  p_lip_spf uuid;
  p_vaseline uuid;
  p_laneige uuid;
  t_am_basic uuid;
  t_am_azelaic uuid;
  t_pm_recovery uuid;
  t_pm_tret uuid;
begin
  insert into public.profiles (id, display_name, timezone)
  values (target_user_id, coalesce(nullif(target_name, ''), 'Arshad'), 'Asia/Kolkata')
  on conflict (id) do nothing;

  insert into public.programme_enrolments (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;

  insert into public.notification_preferences (user_id, timezone)
  values (target_user_id, 'Asia/Kolkata')
  on conflict (user_id) do nothing;

  -- Skip product seeding if user already has products
  if exists (select 1 from public.products where user_id = target_user_id) then
    return;
  end if;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'cetaphil-cleanser', 'Cetaphil Gentle Skin Cleanser', 'Cetaphil', 'cleanser', null, null, 'Massage gently onto damp skin for 30-45 seconds and rinse with lukewarm water. Pat dry softly.', 1, false, false)
  returning id into p_cleanser;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'cetaphil-radiance', 'Cetaphil Bright Healthy Radiance Moisturiser', 'Cetaphil', 'moisturiser', 'Niacinamide', null, 'Apply an even layer over face and neck while skin is slightly damp to lock in hydration.', 3, false, false)
  returning id into p_radiance;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'dr-althea-345', 'Dr. Althea 345 Relief Cream', 'Dr. Althea', 'moisturiser', 'Resveratrol & Panthenol', null, 'Soothing barrier cream. On Tretinoin nights, apply a thin buffer layer before Tretinoin and a sealing layer after.', 2, false, false)
  returning id into p_345;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'azelaic-acid', 'Azelaic Acid', 'Prescription / Clinical', 'treatment', 'Azelaic Acid', '10%', 'Apply a pea-sized thin layer to dry skin on scheduled AM treatment days. Avoid eye corners and nostrils.', 2, false, true)
  returning id into p_azelaic;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'tretinoin', 'Tretinoin', 'Prescription / Clinical', 'treatment', 'Tretinoin', '0.025%', 'Wait until skin is completely dry. Use a pea-sized amount over Dr. Althea buffer cream on scheduled PM treatment nights.', 3, false, true)
  returning id into p_tret;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'boj-spf', 'Beauty of Joseon Aqua-Fresh SPF50+ PA++++', 'Beauty of Joseon', 'sunscreen', 'UV Filters + Rice Seed Water', 'SPF50+ PA++++', 'Apply two finger-lengths evenly across face, ears, and neck 15 minutes before sun exposure.', 4, false, false)
  returning id into p_spf;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'dermdoc-lip-spf', 'DermDoc 1% Hyaluronic Acid + 1% Ceramide SPF50 PA+++ Lip Balm', 'DermDoc', 'lip_care', 'HA + Ceramide + SPF50', 'SPF50 PA+++', 'Swipe generously over lips every morning and reapply after meals or midday sun.', 5, false, false)
  returning id into p_lip_spf;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'vaseline-lip', 'Vaseline Pink Lip Therapy', 'Vaseline', 'lip_care', 'Petrolatum', null, 'Seal moisture into lips before sleep; also shields lip borders on Tretinoin nights.', 5, false, false)
  returning id into p_vaseline;

  insert into public.products (user_id, slug, name, brand, category, active_ingredient, strength, usage_instructions, application_order, is_optional, is_active_treatment)
  values
    (target_user_id, 'laneige-lip-mask', 'Laneige Lip Sleeping Mask', 'Laneige', 'lip_care', 'Berry Fruit Complex', null, 'Optional overnight intensive lip care when lips feel dry or flaky.', 6, true, false)
  returning id into p_laneige;

  -- Routine Templates
  insert into public.routine_templates (user_id, code, period, title, subtitle, default_time)
  values (target_user_id, 'am_basic', 'am', 'Morning routine', 'Protection & hydration', '07:00')
  returning id into t_am_basic;

  insert into public.routine_templates (user_id, code, period, title, subtitle, default_time)
  values (target_user_id, 'am_azelaic', 'am', 'Morning routine', 'Protection & Azelaic care', '07:00')
  returning id into t_am_azelaic;

  insert into public.routine_templates (user_id, code, period, title, subtitle, default_time)
  values (target_user_id, 'pm_recovery', 'pm', 'Evening routine', 'Recovery night', '21:30')
  returning id into t_pm_recovery;

  insert into public.routine_templates (user_id, code, period, title, subtitle, default_time)
  values (target_user_id, 'pm_tretinoin', 'pm', 'Evening routine', 'Tretinoin treatment night', '21:30')
  returning id into t_pm_tret;

  -- AM Basic Steps
  insert into public.routine_steps (user_id, template_id, product_id, step_order, title, instructions, is_optional) values
    (target_user_id, t_am_basic, p_cleanser, 1, 'Cetaphil Gentle Cleanser', 'Gentle cleanse with lukewarm water.', false),
    (target_user_id, t_am_basic, p_radiance, 2, 'Cetaphil Radiance Moisturiser', 'Even hydrating layer over face and neck.', false),
    (target_user_id, t_am_basic, p_spf, 3, 'BOJ Aqua-Fresh SPF50+', 'Two-finger rule for daily UV protection.', false),
    (target_user_id, t_am_basic, p_lip_spf, 4, 'DermDoc SPF50 Lip Balm', 'Protect lips from UV dryness.', false);

  -- AM Azelaic Steps
  insert into public.routine_steps (user_id, template_id, product_id, step_order, title, instructions, is_optional) values
    (target_user_id, t_am_azelaic, p_cleanser, 1, 'Cetaphil Gentle Cleanser', 'Cleanse gently and pat completely dry.', false),
    (target_user_id, t_am_azelaic, p_azelaic, 2, 'Azelaic Acid', 'Pea-sized thin layer on dry skin.', false),
    (target_user_id, t_am_azelaic, p_radiance, 3, 'Cetaphil Radiance Moisturiser', 'Moisturise generously after Azelaic absorbs.', false),
    (target_user_id, t_am_azelaic, p_spf, 4, 'BOJ Aqua-Fresh SPF50+', 'Two-finger rule for full sun protection.', false),
    (target_user_id, t_am_azelaic, p_lip_spf, 5, 'DermDoc SPF50 Lip Balm', 'Finish with SPF lip balm.', false);

  -- PM Recovery Steps
  insert into public.routine_steps (user_id, template_id, product_id, step_order, title, instructions, is_optional) values
    (target_user_id, t_pm_recovery, p_cleanser, 1, 'Cetaphil Gentle Cleanser', 'Remove sunscreen and daily buildup gently.', false),
    (target_user_id, t_pm_recovery, p_345, 2, 'Dr. Althea 345 Relief Cream', 'Generous barrier-repair layer for overnight recovery.', false),
    (target_user_id, t_pm_recovery, p_vaseline, 3, 'Vaseline Lip Therapy Pink', 'Occlusive lip seal before sleep.', false),
    (target_user_id, t_pm_recovery, p_laneige, 4, 'Laneige Lip Sleeping Mask', 'Optional extra overnight lip nourishment.', true);

  -- PM Tretinoin Steps (Sandwich method)
  insert into public.routine_steps (user_id, template_id, product_id, step_order, title, instructions, is_optional) values
    (target_user_id, t_pm_tret, p_cleanser, 1, 'Cetaphil Gentle Cleanser', 'Cleanse gently and let skin dry 10-15 minutes.', false),
    (target_user_id, t_pm_tret, p_345, 2, 'Dr. Althea 345 Relief Cream (Buffer)', 'Thin soothing buffer layer before Tretinoin.', false),
    (target_user_id, t_pm_tret, p_tret, 3, 'Tretinoin', 'Pea-sized dot across face; avoid eyes, nostrils, and lip corners.', false),
    (target_user_id, t_pm_tret, p_345, 4, 'Dr. Althea 345 Relief Cream (Seal)', 'Second gentle layer to lock moisture and reduce irritation.', false),
    (target_user_id, t_pm_tret, p_vaseline, 5, 'Vaseline Lip Therapy Pink', 'Protect and hydrate lips overnight.', false),
    (target_user_id, t_pm_tret, p_laneige, 6, 'Laneige Lip Sleeping Mask', 'Optional intensive lip care.', true);
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_user_skinroutine(
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), 'Arshad')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
