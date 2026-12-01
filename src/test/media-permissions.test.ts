// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const db = new PGlite();
const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const migration = (name: string) => readFileSync(new URL(`../../drizzle/migrations/${name}`, import.meta.url), 'utf8');
async function signIn() {
  await db.exec('BEGIN; SET LOCAL ROLE authenticated;');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [A]);
}
async function visible(path: string, bucket = 'media') {
  return (await db.query('SELECT name FROM storage.objects WHERE name=$1 AND bucket_id=$2', [path, bucket])).rows.length;
}

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated,anon,service_role;
    CREATE SCHEMA storage;
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text,name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
    GRANT USAGE ON SCHEMA storage TO authenticated,anon;
    GRANT SELECT ON storage.objects TO authenticated,anon;`);
  await db.exec(migration('0000_kallan_foundation.sql'));
  await db.exec(migration('0003_scope_community_and_media_reads.sql'));
  await db.query('INSERT INTO auth.users(id,email) VALUES ($1,$2),($3,$4)', [A,'a@example.test',B,'b@example.test']);
  const paths = [`${A}/avatars/own.jpg`, ...['private','avatar','post','hidden-post','business','private-business','event','hidden-event'].map(n => `${B}/images/${n}.jpg`)];
  for (const path of paths) await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES ('media',$1)", [path]);
  await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES ('other',$1)", [`${A}/avatars/own.jpg`]);
  await db.query('UPDATE public.profiles SET avatar_url=$1 WHERE id=$2', [`${B}/images/avatar.jpg`, B]);
  await db.query("INSERT INTO public.posts(author_id,content,image_url,is_hidden) VALUES ($1,'Visible',$2,false),($1,'Hidden',$3,true)", [B,`${B}/images/post.jpg`,`${B}/images/hidden-post.jpg`]);
  // A name equal to image_url used to make the uncorrelated branch expose every file.
  await db.query('INSERT INTO public.businesses(owner_id,name,image_url,is_public) VALUES ($1,$2,$2,true),($1,$3,$3,false)', [B,`${B}/images/business.jpg`,`${B}/images/private-business.jpg`]);
  await db.query("INSERT INTO public.events(author_id,kind,title,image_url,is_hidden) VALUES ($1,'event','Visible',$2,false),($1,'event','Hidden',$3,true)", [B,`${B}/images/event.jpg`,`${B}/images/hidden-event.jpg`]);
  await signIn();
  expect(await visible(`${B}/images/private.jpg`)).toBe(1);
  await db.exec('ROLLBACK;');
  await db.exec(migration('0004_bind_shared_media_to_visible_owner_content.sql'));
}, 60000);
beforeEach(signIn);
afterEach(async () => { await db.exec('ROLLBACK;'); });
afterAll(async () => { await db.close(); });

describe('Private media reads are tied to the file and its sharing owner', () => {
  it('allows the owner to read their unshared image', async () => {
    expect(await visible(`${A}/avatars/own.jpg`)).toBe(1);
  });
  it('denies unrelated private files even when a business name equals its image path', async () => {
    expect(await visible(`${B}/images/private.jpg`)).toBe(0);
  });
  it.each(['avatar','post','business','event'])('preserves authorized shared %s images', async kind => {
    expect(await visible(`${B}/images/${kind}.jpg`)).toBe(1);
  });
  it.each(['hidden-post','private-business','hidden-event'])('denies images attached only to inaccessible %s content', async kind => {
    expect(await visible(`${B}/images/${kind}.jpg`)).toBe(0);
  });
  it.each(['profile','post','business','event'])('cannot publish someone else’s private file through a forged %s reference', async kind => {
    const path = `${B}/images/private.jpg`;
    if (kind === 'profile') await db.query('UPDATE public.profiles SET avatar_url=$1 WHERE id=$2', [path,A]);
    if (kind === 'post') await db.query("INSERT INTO public.posts(author_id,content,image_url) VALUES ($1,'Forged',$2)", [A,path]);
    if (kind === 'business') await db.query("INSERT INTO public.businesses(owner_id,name,image_url,is_public) VALUES ($1,'Forged',$2,true)", [A,path]);
    if (kind === 'event') await db.query("INSERT INTO public.events(author_id,kind,title,image_url) VALUES ($1,'event','Forged',$2)", [A,path]);
    expect(await visible(path)).toBe(0);
  });
  it.each(['avatar','post','event'])('respects blocking when reading shared %s images', async kind => {
    await db.query('INSERT INTO public.blocks(blocker_id,blocked_id) VALUES ($1,$2)', [A,B]);
    expect(await visible(`${B}/images/${kind}.jpg`)).toBe(0);
  });
  it('does not grant access to another bucket', async () => {
    expect(await visible(`${A}/avatars/own.jpg`, 'other')).toBe(0);
  });
  it('does not grant anonymous access', async () => {
    await db.exec('SET LOCAL ROLE anon;');
    await db.query("SELECT set_config('request.jwt.claim.sub','',true)");
    expect(await visible(`${B}/images/avatar.jpg`)).toBe(0);
  });
});