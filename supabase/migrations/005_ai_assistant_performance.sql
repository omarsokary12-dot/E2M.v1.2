-- E2M AI assistant query indexes.
-- Additive and re-runnable: no rows, policies or permissions are changed.

create index if not exists ai_conversations_user_workspace_created_idx
  on public.ai_conversations (user_id, workspace_id, created_at desc);

create index if not exists ai_messages_conversation_created_idx
  on public.ai_messages (conversation_id, created_at asc);

create index if not exists ai_messages_user_conversation_idx
  on public.ai_messages (user_id, conversation_id);

comment on index public.ai_conversations_user_workspace_created_idx is
  'Supports loading the latest AI conversation for the current user and workspace.';
comment on index public.ai_messages_conversation_created_idx is
  'Supports bounded chronological history reads for an owned AI conversation.';
comment on index public.ai_messages_user_conversation_idx is
  'Supports RLS-filtered message reads and writes for the authenticated owner.';
