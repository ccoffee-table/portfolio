#!/usr/bin/env python3
"""Read intrinsic dimensions and dominant colours of local media files."""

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


def _dominant_color(pixels: list[tuple[int, int, int]]) -> str | None:
    buckets: dict[tuple[int, int, int], list[int]] = {}

    for red, green, blue in pixels:
        key = (red >> 4, green >> 4, blue >> 4)
        bucket = buckets.get(key)
        if bucket is None:
            buckets[key] = [1, red, green, blue]
        else:
            bucket[0] += 1
            bucket[1] += red
            bucket[2] += green
            bucket[3] += blue

    if not buckets:
        return None

    count, red, green, blue = max(buckets.values(), key=lambda entry: entry[0])
    return "#{:02x}{:02x}{:02x}".format(
        round(red / count),
        round(green / count),
        round(blue / count),
    )


def image_color(path: Path) -> str | None:
    if path.suffix.lower() == ".svg":
        return None

    try:
        with Image.open(path) as image:
            image.seek(0)
            image.thumbnail((64, 64))
            pixels = [
                (red, green, blue)
                for red, green, blue, alpha in image.convert("RGBA").getdata()
                if alpha > 32
            ]
    except (OSError, ValueError):
        return None

    return _dominant_color(pixels)


def video_color(path: Path) -> str | None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return None

    size = 64
    try:
        result = subprocess.run(
            [
                ffmpeg,
                "-v",
                "error",
                "-ss",
                "0",
                "-i",
                str(path),
                "-frames:v",
                "1",
                "-vf",
                f"scale={size}:{size}",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-",
            ],
            capture_output=True,
        )
    except OSError:
        return None

    expected = size * size * 3
    if result.returncode != 0 or len(result.stdout) < expected:
        return None

    data = result.stdout
    pixels = [
        (data[index], data[index + 1], data[index + 2])
        for index in range(0, expected, 3)
    ]
    return _dominant_color(pixels)


def media_color(path: Path) -> str | None:
    suffix = path.suffix.lower()
    if suffix in VIDEO_EXTENSIONS:
        return video_color(path)
    if suffix in IMAGE_EXTENSIONS:
        return image_color(path)
    return None
