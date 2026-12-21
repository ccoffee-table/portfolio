#!/usr/bin/env python3
"""Read intrinsic dimensions of local image and video files."""

from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

from PIL import Image

IMAGE_EXTENSIONS = {".webp", ".png", ".jpg", ".jpeg", ".gif", ".avif", ".svg"}
VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".m4v"}
MEDIA_EXTENSIONS = IMAGE_EXTENSIONS | VIDEO_EXTENSIONS

_SVG_TAG = re.compile(r"<svg\b[^>]*>", re.IGNORECASE | re.DOTALL)
_ATTRIBUTE = re.compile(r"""([\w:-]+)\s*=\s*["']([^"']*)["']""")
_NUMBER = re.compile(r"^\s*([\d.]+)")


def _svg_dimensions(path: Path) -> tuple[float, float] | None:
    text = path.read_text(encoding="utf-8", errors="replace")
    svg_tag = _SVG_TAG.search(text)
    if not svg_tag:
        return None

    attributes = {
        name.lower(): value
        for name, value in _ATTRIBUTE.findall(svg_tag.group(0))
    }

    width_text = attributes.get("width", "")
    height_text = attributes.get("height", "")

    if "%" not in width_text and "%" not in height_text:
        width_match = _NUMBER.match(width_text)
        height_match = _NUMBER.match(height_text)
        if width_match and height_match:
            width = float(width_match.group(1))
            height = float(height_match.group(1))
            if width > 0 and height > 0:
                return width, height

    view_box = attributes.get("viewbox", "").replace(",", " ").split()
    if len(view_box) == 4:
        try:
            width = float(view_box[2])
            height = float(view_box[3])
        except ValueError:
            return None
        if width > 0 and height > 0:
            return width, height

    return None


def image_dimensions(path: Path) -> tuple[int | float, int | float] | None:
    try:
        if path.suffix.lower() == ".svg":
            return _svg_dimensions(path)
        with Image.open(path) as image:
            return image.width, image.height
    except (OSError, ValueError):
        return None


def video_dimensions(path: Path) -> tuple[int, int] | None:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return None

    try:
        result = subprocess.run(
            [
                ffprobe,
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height",
                "-of",
                "csv=p=0",
                str(path),
            ],
            capture_output=True,
            text=True,
        )
    except OSError:
        return None

    if result.returncode != 0:
        return None

    for line in result.stdout.splitlines():
        parts = line.strip().split(",")
        if len(parts) != 2:
            continue
        try:
            width = int(parts[0])
            height = int(parts[1])
        except ValueError:
            continue
        if width > 0 and height > 0:
            return width, height

    return None


def media_dimensions(path: Path) -> tuple[int | float, int | float] | None:
    suffix = path.suffix.lower()
    if suffix in IMAGE_EXTENSIONS:
        return image_dimensions(path)
    if suffix in VIDEO_EXTENSIONS:
        return video_dimensions(path)
    return None
