# Media library

Every image already on the site, in one place, so an image is uploaded once
and reused rather than uploaded again.

## Where it shows

- **`/admin/media`**: the whole library. Search, filter by where an image is
  used, upload, and choose an image to see where it is used, its description
  and its address to copy.
- **"Choose from library" / "From library"** beside every image field:
  - News: the body toolbar (inserts the image at the cursor), cover image,
    social image.
  - Projects: featured image, sharing image.
  - Passport milestones: photos ("Add from library" adds a line).
  - Leadership: portrait.
  - Videos and 3D tours: thumbnail.

  Choosing an image fills the field and closes the picker. Uploading from the
  picker adds the image to the library and uses it straight away. Where the
  image already has a description elsewhere (a gallery caption, a cover or
  portrait description) and the field's description is empty, it is filled in
  too.

## What is in it

The library has no table of its own; it reads images from where they are used
(`src/lib/repositories/media-library.ts`):

| Kind | From |
| --- | --- |
| Upload | Every image uploaded through the library (`news_images`) |
| Gallery | Gallery album photographs |
| News | Article covers and social images (not deleted articles) |
| Project | Featured and sharing images (not deleted projects) |
| Leadership | Portraits |
| Passport | Milestone photographs |
| Video, 3D tour | Thumbnails |

One address used in several places is one entry listing every use, sorted by
its most recent use. Fields that take only `https://` addresses are offered
only those.

## Uploads and permissions

`media:write` (admin and editor) lists the library and uploads into it.
Uploads are PNG, JPEG or WebP up to 4 MB, never SVG, through the
`libraryImage` UploadThing route, then recorded with `POST /api/admin/media`;
a file that cannot be recorded is deleted again. Gallery albums keep their
own upload, which also adds to the library.

## Deleting safely

Deleting is for admins only (`media:delete`), and only for images uploaded
through the library. Images that belong to a gallery album, an article, a
project and so on are removed by editing that record.

Choosing an upload in `/admin/media` checks whether anything on the site
still uses it, and the delete button shows only when nothing does. The
check reads every text, JSON and array column of every table in the
database (logs and the upload's own record excepted), looking for both the
image's address and its storage key, so it also finds an image pasted into
an article body, a setting, or any other address form storage serves it
from. If anything uses it, the page lists where, and the server refuses the
delete (409) with the same list. The server checks again at the moment of
deleting, with the row locked, so a use added in between still blocks it.

A delete is soft at first:

1. The image leaves the library and pickers straight away, and shows under
   **Recently deleted** with a Restore button for 24 hours. The notice after
   deleting also has Undo.
2. Each night (`/api/cron/nightly`, 02:00 UTC) uploads deleted more than 24
   hours ago are checked once more. One that has been used again in the
   meantime is restored. Otherwise the file is removed from storage, then
   its record. If storage refuses, the record stays and it is tried again
   the next night.

Every delete, restore and final removal is in the audit log
(`media.image.deleted`, `media.image.restored`, `media.image.purged`).

| Route | Permission |
| --- | --- |
| `GET /api/admin/media/{id}`: the upload, where it is used, whether it can be deleted | `media:write` |
| `DELETE /api/admin/media/{id}` | `media:delete` (admin) |
| `POST /api/admin/media/{id}/restore` | `media:delete` (admin) |
| `GET /api/admin/media/deleted` | `media:delete` (admin) |

Migration `0025_media_safe_delete.sql` adds `deleted_at` and `deleted_by` to
`news_images`. Apply it in production (Actions, "Migrate production
database", `up`) when this code goes live: the library list reads
`deleted_at`.
