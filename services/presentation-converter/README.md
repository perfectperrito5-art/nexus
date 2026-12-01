# Nexus Presentation Converter

A small, private HTTP service that converts PowerPoint `.ppt` and `.pptx` files into PDF reading copies using LibreOffice Impress. It is designed to be called by a trusted backend workflow, not directly by public browsers.

## What it does

- Accepts PowerPoint uploads and returns a PDF with the slide pages in order.
- Uses a separate temporary directory and LibreOffice profile for each conversion.
- Enforces upload/output size limits and a conversion timeout.
- Requires a bearer token on conversion requests.
- Runs as a non-root user in the container.
- Deletes temporary source files and generated PDFs when the request finishes.

LibreOffice usually preserves slide geometry, images, tables, diagrams, and backgrounds much better than extracting text in the browser. Rendering can still differ from PowerPoint if the original uses fonts or features unavailable in the container. Add licensed fonts to the image only where legally permitted.

## Run locally with Docker

Generate a strong secret and start the service:

```sh
export CONVERTER_API_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
docker build -t nexus-presentation-converter services/presentation-converter
docker run --rm -p 8080:8080 -e CONVERTER_API_TOKEN="$CONVERTER_API_TOKEN" nexus-presentation-converter
```

Health check:

```sh
curl http://localhost:8080/health
```

Convert a presentation:

```sh
curl --fail-with-body \
  -H "Authorization: Bearer $CONVERTER_API_TOKEN" \
  -F "file=@lecture.pptx" \
  http://localhost:8080/v1/convert \
  -o lecture-reading-copy.pdf
```

The conversion endpoint returns `application/pdf`. Keep this service on a private network or behind HTTPS, and never expose the token to React/Vite client code.

## API

- `GET /health` — liveness check.
- `POST /v1/convert` — multipart field `file`; accepts `.ppt` and `.pptx`; requires `Authorization: Bearer <CONVERTER_API_TOKEN>`; returns PDF bytes.

Common errors: `401` missing/invalid token, `413` size limit exceeded, `415` unsupported extension, `422` invalid/unsupported presentation, `504` conversion timeout, `503` service not configured.

## Production deployment notes

- Deploy separately from the static React frontend (for example, to a container host that supports Docker and LibreOffice).
- Set `CONVERTER_API_TOKEN` in the host's secret/environment settings. Do not commit it.
- Use HTTPS and preferably a private service-to-service network. Restrict who can reach the endpoint.
- Set container memory/CPU limits and a request timeout at the hosting proxy. LibreOffice processes consume significant memory for large or complex slides.
- Do not allow untrusted public clients to call this endpoint directly. A trusted backend must authenticate the caller, enforce document ownership/approval rules, and upload the resulting PDF into Convex Storage.
- Keep the original PowerPoint in Convex Storage. Store the generated PDF as a separate reading representation, and record conversion state so failures can be retried without blocking the original upload.
- Only the generated PDF should be used by the presentation reader and its existing Cache API offline-save flow. Do not add a download link to the student UI.

## Nexus integration

The feature branch adds a Convex internal action that:
1. Runs conversion only for approved PowerPoint documents.
2. Reads the original from Convex Storage and calls this service using server-side Convex environment variables.
3. Stores the generated PDF as a separate Convex Storage object and tracks queued/processing/ready/failed status.
4. Exposes the generated PDF URL to the reader only after it is ready.

The document viewer uses the generated PDF for presentations, supports focused-slide and continuous-scroll modes, and uses the existing offline cache for the generated PDF. Original PowerPoint bytes remain unchanged; Word, standalone PDF, image, and text readers are not intentionally altered.

Before production use, deploy this container and configure these Convex environment variables:
- `PRESENTATION_CONVERTER_URL`: the HTTPS base URL of the converter service, without a trailing slash.
- `PRESENTATION_CONVERTER_TOKEN`: the same strong secret configured as `CONVERTER_API_TOKEN` on the converter host.

The code has not yet been validated by a Docker build or a full Nexus production build in this environment. Treat this as an implementation candidate until CI/build checks and a real sample conversion pass.

## Upload optimization endpoint

The same private service also exposes `POST /v1/optimize`. It is called only by the authenticated Convex `fileOptimization.processUpload` action; the browser never receives the bearer token.

- Accepts every file extension currently accepted by Nexus: PDF, DOC/DOCX, PPT/PPTX, TXT, Markdown, HTML, JPEG, PNG, WebP, GIF, BMP, HEIC and HEIF.
- Returns a smaller, validated candidate in the original format when a safe optimization is possible.
- Returns HTTP 204 when no safe smaller candidate is available. Nexus then keeps the untouched source only if it already meets the final size limit.
- PDF files are optimized with Ghostscript using a print-quality profile. Signed PDFs, form-based PDFs and PDFs with embedded attachments are left unchanged to avoid invalidating signatures or changing interactive content.
- DOCX/PPTX packages are rebuilt with safe ZIP compression and embedded raster images are optimized without changing document XML or media extensions.
- Legacy DOC/PPT files are validated and passed through unchanged. They are already internally compressed, and round-tripping them can alter layout.
- JPEG, PNG, WebP, GIF, BMP and HEIC/HEIF use format-specific image optimizers. Animated media and unsupported color modes are left unchanged. GIF optimization uses gifsicle; HEIC/HEIF support is provided by pillow-heif.
- Plain TXT, Markdown and HTML are passed through unchanged because rewriting their contents to save bytes can change semantics or formatting.

The worker's temporary input ceiling is 100 MB per file. This is a processing-safety ceiling, not the final Nexus library limit. Nexus checks the optimized result before creating a document:
- 10 MB per image;
- 40 MB per non-image document;
- 20 images and 100 MB combined per image document.

A source larger than a final limit is allowed through temporary staging and optimization. If the optimized result is still too large, Nexus deletes the temporary source/candidate and returns the user-safe message `File size is too large`. If optimization cannot produce a smaller valid file, the untouched source is retained only when it already satisfies the final limit.

### Temporary storage lifecycle

The browser first uploads to temporary Convex storage and registers a user-owned staging record. The Convex action retrieves that staged object, calls this private service, checks the result size, and then either keeps the original or stores the smaller candidate. When a candidate is accepted, the original temporary blob is deleted. If the final size check fails, the temporary blob is deleted and no document row is created. Staging cleanup remains a second safety net for interrupted uploads.

The worker does not store user files or retain temporary files after a request. Run the regression tests with `python -m unittest discover -s services/presentation-converter -p 'test_*.py'`. Keep the existing Render deployment and Convex environment variables:
- `PRESENTATION_CONVERTER_URL`: the HTTPS base URL of this service, without a trailing slash.
- `PRESENTATION_CONVERTER_TOKEN`: the same strong secret configured as `CONVERTER_API_TOKEN` on Render.

After merging this feature, Render must rebuild/redeploy the existing service so its Docker image includes Ghostscript, gifsicle, LibreOffice Writer and the Python image libraries. Do not deploy the frontend feature before the worker endpoint is available.
