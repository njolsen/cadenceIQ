-- CIQ-126: a bike photo can be a cut-out (background removed in the browser), saved as a
-- transparent WebP, or PNG where the browser can't write WebP. Same private bucket and
-- own-folder policies; only the allowed types and the size limit change (PNG with
-- transparency is larger than JPEG).

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/webp', 'image/png'],
    file_size_limit = 6291456
where id = 'bike-photos';
