import hmac
import io
import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import Response

app = FastAPI(
    title="Nexus File Processing Service",
    description="Private conversion and safe, format-preserving upload optimization.",
    version="1.1.0",
)

MAX_UPLOAD_BYTES = 30 * 1024 * 1024
MAX_PDF_BYTES = 100 * 1024 * 1024
CONVERSION_TIMEOUT_SECONDS = 90
ALLOWED_EXTENSIONS = {".ppt", ".pptx"}

# The optimizer has a separate temporary-input ceiling. Final Nexus limits
# are checked by the authenticated Convex action after optimization.
MAX_OPTIMIZE_UPLOAD_BYTES = 100 * 1024 * 1024
OPTIMIZE_TIMEOUT_SECONDS = 120
OPTIMIZABLE_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".ppt", ".pptx",
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif",
    ".txt", ".md", ".html", ".htm",
}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif"}
OFFICE_ZIP_EXTENSIONS = {".docx", ".pptx"}
OFFICE_LEGACY_EXTENSIONS = {".doc", ".ppt"}


def require_token(authorization: str | None) -> None:
    expected = os.environ.get("CONVERTER_API_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=503, detail="File processing service is not configured")
    supplied = authorization or ""
    if not supplied.startswith("Bearer ") or not hmac.compare_digest(
        supplied.removeprefix("Bearer ").strip(), expected
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def _run(command: list[str], timeout: int, home: str) -> bool:
    try:
        result = subprocess.run(
            command, capture_output=True, text=True, timeout=timeout,
            check=False, env={**os.environ, "HOME": home},
        )
        return result.returncode == 0
    except (subprocess.TimeoutExpired, OSError):
        return False


def _optimize_image(source: Path, output: Path, suffix: str, home: str) -> bool:
    if suffix == ".gif":
        gifsicle = shutil.which("gifsicle")
        if not gifsicle:
            return False
        return _run([gifsicle, "--optimize=2", "--careful", str(source), "-o", str(output)], 45, home)

    try:
        from PIL import Image, ImageSequence
        try:
            from pillow_heif import register_heif_opener
            register_heif_opener()
        except ImportError:
            pass

        with Image.open(source) as image:
            image.load()
            fmt = image.format
            if suffix in {".heic", ".heif"} and fmt not in {"HEIF", "HEIC"}:
                return False
            if suffix in {".jpg", ".jpeg"}:
                if image.mode not in {"RGB", "L"}:
                    image = image.convert("RGB")
                image.save(output, format="JPEG", quality=86, optimize=True, progressive=True)
            elif suffix == ".png":
                image.save(output, format="PNG", optimize=True, compress_level=9)
            elif suffix == ".webp":
                image.save(output, format="WEBP", quality=86, method=6)
            elif suffix in {".heic", ".heif"}:
                image.save(output, format="HEIF", quality=84)
            elif suffix == ".bmp":
                if image.mode not in {"RGB", "L"}:
                    image = image.convert("RGB")
                image.save(output, format="BMP")
            else:
                return False
        return output.is_file()
    except Exception:
        return False


def _optimize_pdf(source: Path, output: Path, home: str) -> bool:
    gs = shutil.which("gs")
    if not gs:
        return False
    command = [
        gs, "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.7",
        "-dPDFSETTINGS=/printer", "-dDetectDuplicateImages=true",
        "-dCompressFonts=true", "-dSubsetFonts=true",
        "-dNOPAUSE", "-dBATCH", "-dSAFER",
        f"-sOutputFile={output}", str(source),
    ]
    return _run(command, OPTIMIZE_TIMEOUT_SECONDS, home) and output.is_file()


def _optimize_office_package(source: Path, output: Path, suffix: str) -> bool:
    """Recompress embedded raster assets without changing document XML or media types."""
    try:
        from PIL import Image
        import io as _io

        with zipfile.ZipFile(source, "r") as zin, zipfile.ZipFile(output, "w") as zout:
            required = "[Content_Types].xml"
            if required not in zin.namelist():
                return False
            document_entry = "word/document.xml" if suffix == ".docx" else "ppt/presentation.xml"
            if document_entry not in zin.namelist():
                return False
            changed = False
            for item in zin.infolist():
                data = zin.read(item.filename)
                lower = item.filename.lower()
                if lower.startswith(("word/media/", "ppt/media/")) and lower.endswith((".jpg", ".jpeg", ".png", ".webp")):
                    try:
                        with Image.open(_io.BytesIO(data)) as image:
                            image.load()
                            buffer = _io.BytesIO()
                            if lower.endswith((".jpg", ".jpeg")):
                                if image.mode not in {"RGB", "L"}:
                                    image = image.convert("RGB")
                                image.save(buffer, format="JPEG", quality=86, optimize=True, progressive=True)
                            elif lower.endswith(".png"):
                                image.save(buffer, format="PNG", optimize=True, compress_level=9)
                            else:
                                image.save(buffer, format="WEBP", quality=86, method=6)
                            candidate = buffer.getvalue()
                            if candidate and len(candidate) < len(data):
                                data = candidate
                                changed = True
                    except Exception:
                        pass
                zout.writestr(item, data)
        if not changed:
            output.unlink(missing_ok=True)
            return False
        with zipfile.ZipFile(output, "r") as check:
            if check.testzip() is not None or "[Content_Types].xml" not in check.namelist():
                return False
        return True
    except Exception:
        output.unlink(missing_ok=True)
        return False


def _optimize_legacy_office(source: Path, output_dir: Path, suffix: str, profile_dir: Path, home: str) -> Path | None:
    soffice = shutil.which("soffice")
    if not soffice:
        return None
    output_dir.mkdir(parents=True, exist_ok=True)
    # LibreOffice exports back to the same legacy format. It is accepted only
    # after checking the OLE signature and confirming that it is smaller.
    command = [
        soffice, "--headless", "--nologo", "--nodefault", "--nolockcheck",
        f"-env:UserInstallation={profile_dir.as_uri()}",
        "--convert-to", suffix.lstrip("."), "--outdir", str(output_dir), str(source),
    ]
    if not _run(command, OPTIMIZE_TIMEOUT_SECONDS, home):
        return None
    candidate = output_dir / source.name
    if not candidate.is_file() or not candidate.read_bytes().startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
        return None
    return candidate


def _valid_candidate(path: Path, suffix: str) -> bool:
    try:
        if not path.is_file() or path.stat().st_size <= 0:
            return False
        with path.open("rb") as stream:\n            head = stream.read(16)
        if suffix == ".pdf":
            return head.startswith(b"%PDF-")
        if suffix in {".docx", ".pptx"}:
            with zipfile.ZipFile(path, "r") as archive:
                return archive.testzip() is None and "[Content_Types].xml" in archive.namelist()
        if suffix in {".doc", ".ppt"}:
            return head.startswith(bytes.fromhex("D0CF11E0A1B11AE1"))
        if suffix in {".jpg", ".jpeg"}:
            return head.startswith(b"\xff\xd8\xff")
        if suffix == ".png":
            return head.startswith(bytes.fromhex("89504E470D0A1A0A"))
        if suffix == ".gif":
            return head.startswith((b"GIF87a", b"GIF89a"))
        if suffix == ".webp":
            return head.startswith(b"RIFF") and head[8:12] == b"WEBP"
        if suffix == ".bmp":
            return head.startswith(b"BM")
        if suffix in {".heic", ".heif"}:
            return b"ftyp" in head
        return True
    except Exception:
        return False


def _optimize_file(payload: bytes, filename: str) -> bytes | None:
    suffix = Path(filename).suffix.lower()
    if suffix not in OPTIMIZABLE_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    # Plain text formats have no safe, generally beneficial byte-level
    # compression while preserving their exact source content.
    if suffix in {".txt", ".md", ".html", ".htm"}:
        return None

    with tempfile.TemporaryDirectory(prefix="nexus-optimize-") as temp:
        root = Path(temp)
        source = root / f"source{suffix}"
        output = root / f"optimized{suffix}"
        output_dir = root / "office-output"
        profile = root / "profile"
        source.write_bytes(payload)
        optimized = False
        if suffix in IMAGE_EXTENSIONS:
            optimized = _optimize_image(source, output, suffix, temp)
        elif suffix == ".pdf":
            optimized = _optimize_pdf(source, output, temp)
        elif suffix in OFFICE_ZIP_EXTENSIONS:
            optimized = _optimize_office_package(source, output, suffix)
        elif suffix in OFFICE_LEGACY_EXTENSIONS:
            legacy = _optimize_legacy_office(source, output_dir, suffix, profile, temp)
            if legacy:
                output = legacy
                optimized = True

        if not optimized or not _valid_candidate(output, suffix):
            return None
        candidate = output.read_bytes()
        if len(candidate) >= len(payload):
            return None
        return candidate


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
                soffice, "--headless", "--nologo", "--nodefault", "--nolockcheck",
                f"-env:UserInstallation={profile_dir.as_uri()}",
                "--convert-to", "pdf", "--outdir", str(output_dir), str(source_path),
            ]
            try:
                result = subprocess.run(
                    command, capture_output=True, text=True,
                    timeout=CONVERSION_TIMEOUT_SECONDS, check=False,
                    env={**os.environ, "HOME": temp_dir},
                )
            except subprocess.TimeoutExpired as exc:
                raise HTTPException(status_code=504, detail="Presentation conversion timed out") from exc

            if result.returncode != 0 or not output_path.is_file():
                raise HTTPException(status_code=422, detail="This presentation could not be converted. Check that the file is valid.")
            pdf_bytes = output_path.read_bytes()
            if not pdf_bytes.startswith(b"%PDF-"):
                raise HTTPException(status_code=422, detail="The conversion did not produce a valid PDF")
            if len(pdf_bytes) > MAX_PDF_BYTES:
                raise HTTPException(status_code=413, detail="Converted presentation is too large")

        safe_name = Path(original_name).stem.replace('"', "").replace("\\", "")[:120]
        return Response(
            content=pdf_bytes, media_type="application/pdf",
            headers={
                "Content-Disposition": f'inline; filename="{safe_name or "presentation"}.pdf"',
                "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
            },
        )
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Presentation conversion failed: {type(exc).__name__}", flush=True)
        raise HTTPException(status_code=500, detail="Presentation conversion failed") from exc


@app.post("/v1/optimize")
async def optimize_upload(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
) -> Response:
    """Return a smaller, validated same-format candidate, or 204 to keep the source."""
    require_token(authorization)
    original_name = Path(file.filename or "").name
    suffix = Path(original_name).suffix.lower()
    if suffix not in OPTIMIZABLE_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    try:
        payload = await file.read(MAX_OPTIMIZE_UPLOAD_BYTES + 1)
    finally:
        await file.close()
    if not payload:
        raise HTTPException(status_code=400, detail="The file is empty")
    if len(payload) > MAX_OPTIMIZE_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the temporary processing limit")

    try:
        candidate = _optimize_file(payload, original_name)
        if candidate is None:
            return Response(status_code=204, headers={"Cache-Control": "no-store"})
        if len(candidate) >= len(payload):
            return Response(status_code=204, headers={"Cache-Control": "no-store"})
        return Response(
            content=candidate,
            media_type="application/octet-stream",
            headers={
                "X-Optimized-Size": str(len(candidate)),
                "X-Original-Size": str(len(payload)),
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )
    except HTTPException:
        raise
    except Exception as exc:
        print(f"File optimization failed: {type(exc).__name__}", flush=True)
        # A processing failure is not a reason to store a potentially damaged file.
        raise HTTPException(status_code=422, detail="This file could not be safely optimized") from exc
