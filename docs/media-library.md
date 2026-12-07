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

Nothing is deleted from the library: an image stays while anything uses it,
and uploads stay listed.
