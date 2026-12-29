begin;

-- Permanently revoke every visitor identity explicitly linked to an owner
-- account before deleting it. The revocation marker prevents in-flight or
-- later requests carrying an old visitor cookie from recreating that history.
insert into private.visitor_analytics_revocations (visitor_id, revoked_at)
select link.visitor_id, now()
from public.visitor_identity_links as link
join public.users as account on account.id = link.account_id
where account.role = 'owner'
on conflict (visitor_id) do update
set revoked_at = excluded.revoked_at;

-- The visitor foreign-key cascades remove its sessions, page views, and
-- account-link row. No unrelated visitor history is touched.
delete from public.visitors as visitor
where exists (
  select 1
  from public.visitor_identity_links as link
  join public.users as account on account.id = link.account_id
  where link.visitor_id = visitor.id
    and account.role = 'owner'
);

commit;
