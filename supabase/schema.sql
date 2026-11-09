-- IT Library V5 : Supabase schema
-- Run this in Supabase Dashboard -> SQL Editor

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null unique,
  phone text not null,
  ai_subscribed boolean not null default false,
  subscription_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  track text not null,          -- fullstack | mobile | csharp
  stack text not null,          -- html-css | html-css-js | html-bootstrap | react | flutter | java-sqlite | csharp-*
  title text not null,
  level text not null default 'beginner',
  price numeric not null default 0,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  track text not null,
  stack text not null,
  title text not null,
  level text not null default 'beginner',
  price numeric not null default 0,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id) on delete cascade,
  plan text not null,            -- ai-subscription | course | project
  item text,                     -- course/project title when plan is not ai
  amount numeric not null,
  method text not null,          -- bank_transfer | wallet | card
  reference text not null,       -- transaction reference given by student
  status text not null default 'pending',  -- pending | approved | rejected
  created_at timestamptz not null default now()
);

create table if not exists requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id) on delete cascade,
  kind text not null,            -- course | project
  stack text,
  title text not null,
  details text,
  status text not null default 'new',      -- new | in_progress | delivered
  created_at timestamptz not null default now()
);

create table if not exists ai_usage (
  id bigint generated always as identity primary key,
  student_id uuid references students(id) on delete cascade,
  question text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_student on ai_usage (student_id, created_at desc);

-- Keep everyone read-only on catalog data, block direct client writes
-- (all writes go through the server with the service-role key)
alter table students        enable row level security;
alter table payments        enable row level security;
alter table requests        enable row level security;
alter table ai_usage        enable row level security;
alter table courses         enable row level security;
alter table projects        enable row level security;

create policy "catalog read" on courses  for select using (true);
create policy "catalog read" on projects for select using (true);

-- Seed catalog (insert ignore duplicates by title)
insert into courses (track, stack, title, level, price, description) values
 ('fullstack','html-css','HTML & CSS Foundations','beginner',5.00,'Semantic pages, flex and grid layout'),
 ('fullstack','html-css','Responsive Portfolio with HTML & CSS','beginner',7.00,'Media queries and clean design'),
 ('fullstack','html-css-js','JavaScript for Beginners','beginner',8.00,'Variables, DOM events, fetch'),
 ('fullstack','html-css-js','Interactive Quiz App (JS)','intermediate',12.00,'State, timers, scoring logic'),
 ('fullstack','html-bootstrap','Bootstrap 5 UI Kit','beginner',7.00,'Grid, components, navbar patterns'),
 ('fullstack','html-bootstrap','Admin Dashboard with Bootstrap','intermediate',11.00,'Sidebar, tables, modals'),
 ('fullstack','react','React Basics to Hooks','beginner',15.00,'JSX, props, state, useEffect'),
 ('fullstack','react','React + Router Store Project','intermediate',20.00,'Multi-page SPA with cart'),
 ('mobile','flutter','Flutter UI Bootcamp','beginner',15.00,'Widgets, layouts, themes'),
 ('mobile','flutter','Flutter State Management (Provider/Bloc)','intermediate',18.00,'Clean architecture for apps'),
 ('mobile','java-sqlite','Java Swing Essentials','beginner',10.00,'Windows, events, layouts'),
 ('mobile','java-sqlite','Java + SQLite Offline Apps','intermediate',14.00,'CRUD, DAO pattern, backups'),
 ('csharp','csharp-console','C# Console Mastery','beginner',8.00,'Types, OOP, files'),
 ('csharp','csharp-winforms','WinForms Desktop Apps','beginner',12.00,'Forms, controls, events'),
 ('csharp','csharp-aspnet','ASP.NET Core Web API','intermediate',20.00,'Endpoints, EF Core, auth')
on conflict do nothing;

insert into projects (track, stack, title, level, price, description) values
 ('fullstack','html-css','Landing page for a clinic','beginner',15.00,'Pure HTML/CSS, one page'),
 ('fullstack','html-css-js','To-Do list with local storage','beginner',20.00,'Vanilla JS CRUD'),
 ('fullstack','html-bootstrap','Restaurant site with menu','beginner',25.00,'Bootstrap responsive kit'),
 ('fullstack','react','Movie search SPA','intermediate',45.00,'React + public API'),
 ('mobile','flutter','Notes app with dark mode','intermediate',60.00,'Flutter + local db'),
 ('mobile','java-sqlite','Student records desktop app','intermediate',50.00,'Java Swing + SQLite'),
 ('csharp','csharp-console','Inventory CLI manager','beginner',20.00,'C# console OOP'),
 ('csharp','csharp-winforms','POS desktop system','advanced',120.00,'WinForms + SQL Server'),
 ('csharp','csharp-aspnet','Blog REST API with JWT','advanced',90.00,'ASP.NET Core + EF')
on conflict do nothing;
