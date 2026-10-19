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

## Integration status

This service is the isolated conversion component only. Nexus's Convex schema, upload lifecycle, reader selection, and offline caching are intentionally not changed in this first PR. The next integration step must add server-side orchestration and conversion metadata, then use the existing PDF reading engine for both continuous and focused-slide modes. This avoids a partially wired client that exposes the service secret or breaks current document readers.
