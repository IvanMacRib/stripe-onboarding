-- Create a function to search documents using pgvector similarity
-- Run this in your Supabase SQL Editor

create or replace function match_documents (
  query_embedding vector(1536),
  match_threshold float,
  match_count int
)
returns table (
  id text,
  content text,
  url text,
  title text,
  distance float
)
language sql stable
as $$
  select
    id,
    content,
    url,
    title,
    1 - (embedding <=> query_embedding) as distance
  from connect_docs
  where 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;
