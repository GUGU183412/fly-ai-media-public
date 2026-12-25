"""Prepare image copies for AI asset storage while retaining original filenames."""

import argparse
import hashlib
import io
import json
import os
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageCms, ImageOps, UnidentifiedImageError

SUPPORTED = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".webp": "WEBP"}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def encode_image(image, image_format, quality):
    buffer = io.BytesIO()
    profile = {"icc_profile": image.info["icc_profile"]} if image.info.get("icc_profile") else {}
    if image_format == "JPEG":
        image.convert("RGB").save(buffer, format=image_format, quality=quality, optimize=True, **profile)
    elif image_format == "PNG":
        image.save(buffer, format=image_format, optimize=True, compress_level=9, **profile)
    else:
        image.save(buffer, format=image_format, quality=quality, method=6, **profile)
    return buffer.getvalue()


def prepare_file(source, target, max_edge, max_bytes):
    original = source.read_bytes()
    with Image.open(io.BytesIO(original)) as opened:
        if getattr(opened, "n_frames", 1) != 1:
            raise ValueError("Animated images require a separate processing request")
        opened.load()
        image_format = SUPPORTED[source.suffix.lower()]
        if opened.format != image_format:
            raise ValueError("The file extension does not match the image format")
        image = ImageOps.exif_transpose(opened)
        before_size = image.size
        compliant = max(before_size) <= max_edge and len(original) <= max_bytes
        prepared = original
        if not compliant:
            if image.mode == "CMYK":
                if image.info.get("icc_profile"):
                    srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB"))
                    image = ImageCms.profileToProfile(image, io.BytesIO(image.info["icc_profile"]), srgb, outputMode="RGB")
                    image.info["icc_profile"] = srgb.tobytes()
                else:
                    image = image.convert("RGB")
            if image_format != "JPEG":
                image = image.convert("RGBA" if "transparency" in image.info or "A" in image.getbands() else "RGB")
            image.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
            while True:
                for quality in (90, 85):
                    prepared = encode_image(image, image_format, quality)
                    if len(prepared) <= max_bytes:
                        break
                    if image_format == "PNG":
                        break
                if len(prepared) <= max_bytes:
                    break
                smaller_edge = int(max(image.size) * 0.85)
                if smaller_edge < 1:
                    raise ValueError("Cannot meet the requested byte limit")
                image.thumbnail((smaller_edge, smaller_edge), Image.Resampling.LANCZOS)

    with Image.open(io.BytesIO(prepared)) as checked:
        checked.load()
        dimensions = ImageOps.exif_transpose(checked).size
        if max(dimensions) > max_edge or len(prepared) > max_bytes:
            raise ValueError("Prepared image does not meet the size limits")

    state = "copied" if compliant else "processed"
    if target.exists():
        if target.read_bytes() != prepared:
            raise ValueError("The destination already contains a different file")
        state = "reused"
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as output:
                temporary = Path(output.name)
                output.write(prepared)
            # Publish the completed file atomically, preserving existing destinations.
            try:
                os.link(temporary, target)
            except FileExistsError:
                if target.read_bytes() != prepared:
                    raise ValueError("Another run created a different destination file")
                state = "reused"
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)

    return {
        "source": str(source),
        "output": str(target),
        "original_filename": source.name,
        "state": state,
        "before_pixels": list(before_size),
        "after_pixels": list(dimensions),
        "before_bytes": len(original),
        "after_bytes": len(prepared),
        "source_sha256": sha256(original),
        "output_sha256": sha256(prepared),
        "visual_review": "pending",
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--max-edge", type=int, default=2048)
    parser.add_argument("--max-bytes", type=int, default=5_000_000)
    args = parser.parse_args()
    source = args.input.resolve()
    destination = args.out.resolve()
    if args.max_edge < 1 or args.max_bytes < 1:
        parser.error("Image limits must be positive integers")
    if not source.exists():
        parser.error("The input does not exist")
    if destination == source or destination.is_relative_to(source):
        parser.error("Choose a separate destination outside the source")
    files = sorted(source.rglob("*")) if source.is_dir() else [source]
    images = [item for item in files if item.is_file() and item.suffix.lower() in SUPPORTED]
    if not images:
        parser.error("No supported JPG, PNG or WebP images were found")
    results = []
    failed = []
    for item in images:
        relative = item.relative_to(source) if source.is_dir() else Path(item.name)
        target = destination / relative
        try:
            if not target.resolve().is_relative_to(destination):
                raise ValueError("The destination path leaves the output directory")
            results.append(prepare_file(item, target, args.max_edge, args.max_bytes))
        except (OSError, ValueError, UnidentifiedImageError) as error:
            failed.append({"source": str(item), "error": str(error)})
    print(json.dumps({
        "max_edge": args.max_edge,
        "max_bytes": args.max_bytes,
        "images": results,
        "failed": failed,
    }, ensure_ascii=False, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
