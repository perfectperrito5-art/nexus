import hmac
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import Response

app = FastAPI(
    title="Nexus Presentation Converter",
    description="Private service for converting PowerPoint presentations into PDF reading copies.",
    version="1.0.0",
)

MAX_UPLOAD_BYTES = 30 * 1024 * 1024
MAX_PDF_BYTES = 100 * 1024 * 1024
CONVERSION_TIMEOUT_SECONDS = 90
ALLOWED_EXTENSIONS = {".ppt", ".pptx"}


def require_token(authorization: str | None) -> None:
    expected = os.environ.get("CONVERTER_API_TOKEN", "")
    if not expected:
        # Fail closed: conversion must never be exposed without a configured secret.
        raise HTTPException(status_code=503, detail="Conversion service is not configured")
    supplied = authorization or ""
    if not supplied.startswith("Bearer ") or not hmac.compare_digest(
        supplied.removeprefix("Bearer ").strip(), expected
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/health")
def health() -> dict[str, str]:
    """Container health check; intentionally does not reveal configuration."""
    return {"status": "ok"}


@app.post("/v1/convert")
async def convert_presentation(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
) -> Response:
    require_token(authorization)

    original_name = Path(file.filename or "").name
    suffix = Path(original_name).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Upload a .ppt or .pptx presentation")

    try:
        payload = await file.read(MAX_UPLOAD_BYTES + 1)
    finally:
        await file.close()

    if not payload:
        raise HTTPException(status_code=400, detail="The presentation is empty")
    if len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Presentation exceeds the 30 MB limit")

    soffice = shutil.which("soffice")
    if not soffice:
        raise HTTPException(status_code=503, detail="Presentation conversion is unavailable")

    try:
        with tempfile.TemporaryDirectory(prefix="nexus-convert-") as temp_dir:
            root = Path(temp_dir)
            source_dir = root / "source"
            output_dir = root / "output"
            profile_dir = root / "profile"
            source_dir.mkdir()
            output_dir.mkdir()
            source_path = source_dir / f"presentation{suffix}"
            output_path = output_dir / "presentation.pdf"
            source_path.write_bytes(payload)

            command = [
                soffice,
                "--headless",
                "--nologo",
                "--nodefault",
                "--nolockcheck",
                f"-env:UserInstallation={profile_dir.as_uri()}",
                "--convert-to",
                "pdf",
                "--outdir",
                str(output_dir),
                str(source_path),
            ]
            try:
                result = subprocess.run(
                    command,
                    capture_output=True,
                    text=True,
                    timeout=CONVERSION_TIMEOUT_SECONDS,
                    check=False,
                    env={**os.environ, "HOME": temp_dir},
                )
            except subprocess.TimeoutExpired as exc:
                raise HTTPException(
                    status_code=504, detail="Presentation conversion timed out"
                ) from exc

            if result.returncode != 0 or not output_path.is_file():
                # Do not return office output or internal filesystem paths to clients.
                raise HTTPException(
                    status_code=422,
                    detail="This presentation could not be converted. Check that the file is valid.",
                )

            pdf_bytes = output_path.read_bytes()
            if not pdf_bytes.startswith(b"%PDF-"):
                raise HTTPException(status_code=422, detail="The conversion did not produce a valid PDF")
            if len(pdf_bytes) > MAX_PDF_BYTES:
                raise HTTPException(status_code=413, detail="Converted presentation is too large")

        safe_name = Path(original_name).stem.replace('"', "").replace("\\", "")[:120]
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'inline; filename="{safe_name or "presentation"}.pdf"',
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )
    except HTTPException:
        raise
    except Exception as exc:
        # Keep error details in server logs only.
        print(f"Presentation conversion failed: {type(exc).__name__}", flush=True)
        raise HTTPException(status_code=500, detail="Presentation conversion failed") from exc
