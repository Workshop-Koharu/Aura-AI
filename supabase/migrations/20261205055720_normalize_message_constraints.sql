alter table public.messages
  drop constraint if exists messages_content_check;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'messages_content_length_check'
      and conrelid = 'public.messages'::regclass
  ) then
    alter table public.messages
      add constraint messages_content_length_check
      check (char_length(content) between 1 and 24000);
  end if;
end
$$;
