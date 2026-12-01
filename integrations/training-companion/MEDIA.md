# Private exercise reference images

2026-11-30 — local implementation, not deployed. Requested by Aidan as part of the execution/programming upgrade.

## Audit and decision

The old 24,000-character data URL permits roughly 18 KB of binary image data. Four images can consume about 96 KB before JSON overhead. The existing implementation copies these strings into library records, saved workout guidance snapshots and operation receipts, all sharing a 1 MB account object. Raising that inline limit alone would exhaust the account faster and enlarge every history/MCP response.

Keep the four captioned references per exercise. Retain the old inline format and validation unchanged, with no backfill. New references use immutable, athlete-scoped assets outside the account object. Existing full-replacement exercise operations accept a mix of `{dataUrl,caption,source}` and `{imageId,caption,source}`. Source is attribution text, not a remotely fetched URL.

## Storage and limits

- Production: binary original and thumbnail objects under `media/<athlete>/<content-id>/<variant>` in the existing private Netlify Blobs namespace. No public bucket, signed public URL, cookie authentication or provider/account change. Local preview uses separate SQLite object keys with base64 payloads; it never accesses production.
- Original: PNG, JPEG or WebP, up to 3,000,000 decoded bytes, 20 megapixels, 8192 pixels per edge. Original bytes and pixel resolution are retained, including any embedded metadata.
- Thumbnail: the same reference at up to 480 pixels per edge and 100,000 decoded bytes. Browser generates this using canvas. MCP caller supplies it. Server does not generate thumbnails or fetch URLs; this avoids native image-processing deployment dependencies. Matching thumbnail content is a caller responsibility.
- Validation: strict canonical base64, permitted MIME matching detected raster type, byte/dimension limits using `image-size` 2.0.4 (Node >=18, compatible with the existing Node 20 deployment). Header validation is not a full pixel decode or corruption scan. Browser decodes uploads before submission. Unsupported formats stay rejected.
- Account stores compact metadata and SHA-256 upload request digests, never the new image bytes. Asset identity is content-derived and writes use `onlyIfNew`. Replays reuse the receipt; interrupted writes can resume. Metadata/receipt admission is atomic with the account CAS, after both variants are stored. Failed writes may leave inaccessible orphan objects; no automatic cleanup is implemented.
- Initial per-athlete ceiling: 200 assets / 300 MB of indexed bytes. The existing 1 MB account ceiling still applies to metadata and receipts. No eviction. Removed/replaced references retain assets because old workout snapshots may still use them. A future reachability-aware garbage collector/export must include receipts, snapshots and incomplete uploads before deleting anything.
- HTTP body ceiling is 4.2 MB for `create_exercise_image`; other operations retain 150 KB. This accommodates base64 and two images while staying below the provider's buffered request ceiling. Actual assistant-client input/output limits may be smaller.

Netlify supports binary blob values and conditional writes; blobs require an authenticated serving function rather than exposing data directly: [Blobs API](https://docs.netlify.com/build/data-and-storage/netlify-blobs/). Provider payload limits: [Functions configuration](https://docs.netlify.com/build/functions/configuration/). Header-parser behavior: [image-size documentation](https://github.com/image-size/image-size/blob/main/Readme.md).

## MCP / API workflow

1. Search/get the owned exercise and its revision.
2. `create_exercise_image({operationId,dataUrl,thumbnailDataUrl})` uploads real image bytes and returns `imageId`, dimensions and byte sizes. Retry the exact same arguments/operation ID after an uncertain outcome. Do not fabricate image bytes, IDs or reference sources.
3. Call `create_exercise` or `update_exercise` with the desired complete images list. Preserve other references and fields. Updates require `expectedRevision` and a separate operation ID. Caption/source edits use the same existing operation.
4. To replace a picture, upload a new asset and replace only that reference in the exercise. Historical guidance keeps its old immutable ID and caption. A workout plan only adopts new guidance through explicit revision refresh.
5. `get_exercise_image({id,variant})` returns an owned thumbnail by default, or original on explicit request. MCP returns an image content block plus metadata (without duplicating the base64 in structuredContent); the browser API returns a data URL. Both operations use normal training scopes, membership checks and browser account binding. Foreign image attachment/read fails closed.

There are now 18 local MCP tools, including the preceding programming/analytics increment. This does not mean the installed live connector has them. Deployment and refreshed ChatGPT/Claude discovery are required. End-to-end attachment from ChatGPT also depends on that client being able to supply actual image bytes and a thumbnail; the server contract does not grant access to arbitrary conversation attachments or generation artifacts. A streaming/chunked upload or approved URL-ingestion workflow is future work if client payload limits prevent direct upload.

## Interface

The library and workout player share image rendering. Visible references load thumbnails with authenticated requests; closed guidance sections in Up Next do not load image bytes. An Expand image button opens a dismissible full-size dialog and retrieves the original only on demand. Legacy inline images expand using their existing bytes; no lost resolution can be recovered. A small in-memory thumbnail cache is cleared on sign-out, including late response protection. Full images are not written into local workout drafts.

Upload intents are retained for same-intent retries; uploaded assets are attached to the exercise only when its draft is saved. Failed validation/size submissions allow choosing a different image. Device storage can still fail for large pending upload intents; keep the page open to retry in that case.

## Verification and remaining acceptance

Automated coverage: mixed image formats, ownership, read-only denial, deduplication, operation conflicts, partial storage failures/restart, snapshot preservation, bounds, enlarged upload bodies and MCP discovery. Full execution/programming/media suite and production build are run together.

Chrome synthetic preview verified on 2026-11-30: legacy inline rendering, stored thumbnail rendering, expansion of a 1200 × 800 original in a dismissible viewer, and collapsed/expandable references during Up Next. Exercise expiry visibly retained 0/1 logged sets. Preview left open at http://127.0.0.1:8815/training/ (host process 23208, sample SQLite only). Browser file-picker upload/retry, physical iPhone layout/behavior, production Blobs round trip and actual ChatGPT/Claude image-byte transfer remain unverified. No production migration, source-mirror synchronization or release has run.

Final local checks: 38 Node tests pass; production function/UI bundle builds; record validation and git diff whitespace checks pass. A pre-existing concurrency test now retries the request that actually won instead of assuming the first request wins.
