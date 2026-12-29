import io
import uuid
from pathlib import Path
from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

from .config import (
    API_BASE_URL,
    MAX_IMAGE_SIZE_BYTES,
    MAX_RECEIPT_SIZE_BYTES,
    S3_BUCKET,
    S3_PUBLIC_BASE_URL,
    STORAGE_BACKEND,
    UPLOAD_DIR,
)

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ("JPEG", ".jpg"),
    "image/png": ("PNG", ".png"),
    "image/webp": ("WEBP", ".webp"),
}

ALLOWED_RECEIPT_TYPES = {
    **ALLOWED_IMAGE_TYPES,
    "application/pdf": ("PDF", ".pdf"),
}


def ensure_upload_dirs() -> None:
    for sub in ("public/avatars", "public/properties", "public/households", "private/receipts"):
        (UPLOAD_DIR / sub).mkdir(parents=True, exist_ok=True)


def _validate_and_sanitize_image(raw: bytes, content_type: str, max_dim: int = 1600) -> tuple[bytes, str]:
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, and WebP images are allowed.")
    if len(raw) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds maximum allowed file size (5 MB).")
    fmt, ext = ALLOWED_IMAGE_TYPES[content_type]
    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw)) as img:
            img = ImageOps.exif_transpose(img)
            if fmt == "JPEG" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            img.thumbnail((max_dim, max_dim))
            out = io.BytesIO()
            save_kwargs = {"quality": 85} if fmt in ("JPEG", "WEBP") else {}
            # Saving freshly strips EXIF/GPS metadata
            img.save(out, format=fmt, **save_kwargs)
            return out.getvalue(), ext
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or corrupted image file.")


async def save_public_image(file: UploadFile, category: str, max_dim: int = 1600) -> tuple[str, str]:
    """
    Validate, strip EXIF, resize, and store a public image (avatars, properties, households).
    Returns (storage_key, public_url).
    """
    if category not in ("avatars", "properties", "households"):
        raise HTTPException(status_code=400, detail="Invalid upload category.")
    raw = await file.read()
    cleaned, ext = _validate_and_sanitize_image(raw, file.content_type or "", max_dim=max_dim)
    key = f"public/{category}/{uuid.uuid4().hex}{ext}"

    if STORAGE_BACKEND == "s3" and S3_BUCKET:
        _put_s3(key, cleaned, file.content_type or "image/jpeg")
        base = S3_PUBLIC_BASE_URL.rstrip("/") if S3_PUBLIC_BASE_URL else f"https://{S3_BUCKET}.s3.amazonaws.com"
        return key, f"{base}/{key}"

    ensure_upload_dirs()
    target = (UPLOAD_DIR / key).resolve()
    if not str(target).startswith(str(UPLOAD_DIR)):
        raise HTTPException(status_code=400, detail="Invalid storage path.")
    target.write_bytes(cleaned)
    return key, f"{API_BASE_URL}/uploads/{key}"


async def save_private_receipt(file: UploadFile) -> str:
    """
    Validate and store an expense receipt in private storage (never served directly under /uploads).
    Returns storage_key.
    """
    content_type = file.content_type or ""
    if content_type not in ALLOWED_RECEIPT_TYPES:
        raise HTTPException(status_code=400, detail="Receipts must be JPEG, PNG, WebP, or PDF.")
    raw = await file.read()
    if len(raw) > MAX_RECEIPT_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="Receipt exceeds maximum size (8 MB).")

    if content_type == "application/pdf":
        if not raw.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="Invalid PDF file.")
        data, ext = raw, ".pdf"
    else:
        data, ext = _validate_and_sanitize_image(raw, content_type, max_dim=2000)

    key = f"private/receipts/{uuid.uuid4().hex}{ext}"
    if STORAGE_BACKEND == "s3" and S3_BUCKET:
        _put_s3(key, data, content_type)
        return key

    ensure_upload_dirs()
    target = (UPLOAD_DIR / key).resolve()
    if not str(target).startswith(str(UPLOAD_DIR)):
        raise HTTPException(status_code=400, detail="Invalid storage path.")
    target.write_bytes(data)
    return key


def read_private_file(storage_key: str) -> tuple[Path, str]:
    if not storage_key.startswith("private/"):
        raise HTTPException(status_code=403, detail="Access denied.")
    target = (UPLOAD_DIR / storage_key).resolve()
    if not str(target).startswith(str(UPLOAD_DIR)) or not target.exists():
        raise HTTPException(status_code=404, detail="Receipt not found.")
    ext = target.suffix.lower()
    mime = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".pdf": "application/pdf",
    }.get(ext, "application/octet-stream")
    return target, mime


def delete_stored_file(storage_key: str | None) -> None:
    if not storage_key:
        return
    if STORAGE_BACKEND == "s3" and S3_BUCKET:
        return
    target = (UPLOAD_DIR / storage_key).resolve()
    if str(target).startswith(str(UPLOAD_DIR)) and target.exists():
        try:
            target.unlink()
        except OSError:
            pass


def _put_s3(key: str, data: bytes, content_type: str) -> None:
    try:
        import boto3
    except ImportError as exc:
        raise RuntimeError("STORAGE_BACKEND=s3 requires boto3 to be installed.") from exc
    from .config import S3_ENDPOINT_URL, S3_REGION

    client = boto3.client("s3", region_name=S3_REGION, endpoint_url=S3_ENDPOINT_URL or None)
    client.put_object(Bucket=S3_BUCKET, Key=key, Body=data, ContentType=content_type)
