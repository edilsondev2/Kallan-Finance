ALTER POLICY "Users read own or shared media" ON storage.objects
TO authenticated
USING (
  bucket_id = 'media'
  AND (SELECT auth.uid()) IS NOT NULL
  AND (
    (storage.foldername(objects.name))[1] = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.profiles pr
      WHERE pr.avatar_url = objects.name
        AND pr.id::text = (storage.foldername(objects.name))[1]
    )
    OR EXISTS (
      SELECT 1 FROM public.posts po
      WHERE po.image_url = objects.name
        AND po.author_id::text = (storage.foldername(objects.name))[1]
    )
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.image_url = objects.name
        AND b.owner_id::text = (storage.foldername(objects.name))[1]
    )
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.image_url = objects.name
        AND e.author_id::text = (storage.foldername(objects.name))[1]
    )
  )
);