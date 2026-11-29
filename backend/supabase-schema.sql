-- Thử Thách Gia Đình – lược đồ Supabase cho bản đồng bộ nhiều máy (V3).
-- Bản 2.0 hiện CHƯA dùng file này: dữ liệu vẫn nằm trong trình duyệt. File này là bản thiết kế để chuyển lên máy chủ
-- khi cần: phân quyền thật (RLS), đồng bộ nhiều điện thoại, sổ điểm không thể sửa từ phía trình duyệt.
-- Chạy trong Supabase → SQL Editor.

create extension if not exists pgcrypto;

create table families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  motto text default '',
  code text not null unique check (code ~ '^[A-Z]{3}-[0-9]{4}$'),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  user_id uuid references auth.users(id),          -- null = thành viên không có tài khoản riêng (trẻ nhỏ)
  name text not null check (char_length(name) between 1 and 30),
  role text not null,                               -- Bố, Mẹ, Con, Cháu, Ông, Bà, Khác
  perm text not null check (perm in ('parent','member','child')),
  avatar text default '🙂',
  birth_year int,
  big_text boolean default false,
  archived boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index on members(family_id);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  description text default '' check (char_length(description) <= 500),
  category text not null,
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  points int not null check (points between 1 and 200),
  due_at timestamptz,
  photo_path text,
  created_by uuid not null references members(id),
  cancelled boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table task_assignments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  member_id uuid not null references members(id),
  status text not null default 'new' check (status in ('new','accepted','doing','pending','done','cancelled')),
  proof_photo_path text,
  note text,
  submitted_at timestamptz,
  done_at timestamptz,
  approved_by uuid references members(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (task_id, member_id)
);

create table task_history (
  id bigserial primary key,
  assignment_id uuid not null references task_assignments(id) on delete cascade,
  by_member uuid references members(id),
  from_status text, to_status text not null, note text,
  at timestamptz default now()
);

-- Sổ điểm: CHỈ ghi thêm (append-only). idem_key unique => không thể cộng trùng.
create table point_transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  member_id uuid not null references members(id),
  amount int not null check (amount <> 0),
  type text not null check (type in ('earn','bonus','spend','refund')),
  idem_key text not null unique,
  ref_type text, ref_id uuid, note text,
  by_member uuid references members(id),
  at timestamptz default now()
);

create table rewards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  title text not null, emoji text default '🎁',
  cost int not null check (cost between 1 and 10000),
  active boolean default true,
  created_at timestamptz default now(), updated_at timestamptz default now()
);

create table reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references rewards(id),
  member_id uuid not null references members(id),
  cost int not null,
  status text not null default 'requested' check (status in ('requested','approved','delivered','rejected','cancelled')),
  created_at timestamptz default now(), updated_at timestamptz default now()
);

create table member_achievements (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id),
  badge_id text not null,
  auto boolean default true, by_member uuid references members(id), note text,
  at timestamptz default now(),
  unique (member_id, badge_id)
);

create table memories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  title text not null, body text default '', category text not null,
  happened_on date not null, member_ids uuid[] default '{}', photo_paths text[] default '{}',
  created_by uuid references members(id),
  created_at timestamptz default now(), updated_at timestamptz default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  to_member uuid not null references members(id) on delete cascade,
  text text not null, ref jsonb, read boolean default false,
  at timestamptz default now()
);

create table activity_logs (
  id bigserial primary key,
  family_id uuid not null references families(id) on delete cascade,
  by_member uuid references members(id), kind text, text text, ref jsonb,
  at timestamptz default now()
);

-- ===== Phân quyền (RLS) =====
create or replace function my_member(fam uuid) returns members language sql stable security definer as $$
  select * from members where family_id = fam and user_id = auth.uid() and not archived limit 1
$$;

alter table families enable row level security;
alter table members enable row level security;
alter table tasks enable row level security;
alter table task_assignments enable row level security;
alter table point_transactions enable row level security;
alter table rewards enable row level security;
alter table reward_redemptions enable row level security;
alter table memories enable row level security;

create policy fam_read on families for select using ((my_member(id)).id is not null);
create policy mem_read on members for select using ((my_member(family_id)).id is not null);
create policy mem_admin on members for all using ((my_member(family_id)).perm = 'parent');
create policy task_read on tasks for select using ((my_member(family_id)).id is not null);
create policy task_write on tasks for insert with check ((my_member(family_id)).perm in ('parent','member'));
create policy pts_read on point_transactions for select using ((my_member(family_id)).id is not null);
-- KHÔNG có policy insert/update/delete cho point_transactions: chỉ hàm approve_assignment() (security definer) được ghi.
create policy rw_read on rewards for select using ((my_member(family_id)).id is not null);
create policy rw_admin on rewards for all using ((my_member(family_id)).perm = 'parent');
create policy memo_read on memories for select using ((my_member(family_id)).id is not null);
create policy memo_write on memories for insert with check ((my_member(family_id)).id is not null);

-- Xác nhận nhiệm vụ + cộng điểm trong MỘT giao dịch, chặn tự duyệt và cộng trùng
create or replace function approve_assignment(a_id uuid) returns void language plpgsql security definer as $$
declare a task_assignments; t tasks; me members;
begin
  select * into a from task_assignments where id = a_id for update;
  select * into t from tasks where id = a.task_id;
  me := my_member(t.family_id);
  if me.id is null or me.perm = 'child' then raise exception 'not allowed'; end if;
  if me.id = a.member_id then raise exception 'cannot approve own task'; end if;
  if a.status <> 'pending' then raise exception 'not pending'; end if;
  update task_assignments set status = 'done', done_at = now(), approved_by = me.id, updated_at = now() where id = a_id;
  insert into task_history(assignment_id, by_member, from_status, to_status) values (a_id, me.id, 'pending', 'done');
  insert into point_transactions(family_id, member_id, amount, type, idem_key, ref_type, ref_id, note, by_member)
    values (t.family_id, a.member_id, t.points, 'earn', 'task:' || a_id, 'assignment', a_id, t.title, me.id)
    on conflict (idem_key) do nothing;
end $$;
