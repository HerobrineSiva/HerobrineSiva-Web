begin;

alter table public.timeline_events
  drop constraint timeline_events_achievement_id_fkey;

alter table public.timeline_events
  add constraint timeline_events_achievement_id_fkey
  foreign key (achievement_id)
  references public.achievements(id)
  on delete restrict;

commit;