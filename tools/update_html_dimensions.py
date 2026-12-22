#!/usr/bin/env python3
"""Add or refresh dimensions and placeholder colour on local media in HTML."""

from __future__ import annotations

import html
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

from media_info import MEDIA_EXTENSIONS, media_color, media_dimensions

MEDIA_TAG = re.compile(
    r"""<(img|video)\b([^<>]*?)>""",
    re.IGNORECASE | re.DOTALL,
)
SRC_ATTRIBUTE = re.compile(
    r"""(?<![\w-])src\s*=\s*(["'])(.*?)\1""",
    re.IGNORECASE | re.DOTALL,
)
SIZE_ATTRIBUTE = re.compile(
    r"""\s+(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)""",
    re.IGNORECASE | re.DOTALL,
)
COLOR_ATTRIBUTE = re.compile(
    r"""\s+data-preload-color\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)""",
    re.IGNORECASE | re.DOTALL,
)


def _local_media_path(html_path: Path, src: str, repo_root: Path) -> Path | None:
    source = html.unescape(src).strip()
    parsed = urlsplit(source)
    if not parsed.path or parsed.scheme or source.startswith("//"):
        return None

    media_path = (html_path.parent / unquote(parsed.path)).resolve()
    try:
        media_path.relative_to(repo_root)
    except ValueError:
        return None

    if not media_path.is_file():
        print(
            f"Warning: missing media file referenced by "
            f"{html_path.relative_to(repo_root)}: {parsed.path}",
            file=sys.stderr,
        )
        return None

    if media_path.suffix.lower() not in MEDIA_EXTENSIONS:
        return None

    return media_path


def _rewrite_tag(
    match: re.Match[str],
    html_path: Path,
    repo_root: Path,
) -> str:
    tag = match.group(1)
    attributes = match.group(2)
    src_match = SRC_ATTRIBUTE.search(attributes)
    if not src_match:
        return match.group(0)

    media_path = _local_media_path(html_path, src_match.group(2), repo_root)
    if not media_path:
        return match.group(0)

    dimensions = media_dimensions(media_path)
    if not dimensions:
        print(
            f"Warning: could not read dimensions for {media_path.name}",
            file=sys.stderr,
        )
        return match.group(0)

    width = max(1, round(dimensions[0]))
    height = max(1, round(dimensions[1]))
    color = media_color(media_path)

    cleaned = attributes.rstrip()
    self_closing = cleaned.endswith("/")
    if self_closing:
        cleaned = cleaned[:-1].rstrip()
    cleaned = SIZE_ATTRIBUTE.sub("", cleaned)
    cleaned = COLOR_ATTRIBUTE.sub("", cleaned).rstrip()
    closing = " />" if self_closing else ">"
    color_attribute = f' data-preload-color="{color}"' if color else ""

    return (
        f"<{tag}{cleaned}{color_attribute}"
        f' width="{width}" height="{height}"{closing}'
    )


def update_html_file(html_path: Path, repo_root: Path) -> int:
    original = html_path.read_text(encoding="utf-8")
    updated_tags = 0

    def replace(match: re.Match[str]) -> str:
        nonlocal updated_tags
        before = match.group(0)
        after = _rewrite_tag(match, html_path, repo_root)
        if after != before:
            updated_tags += 1
        return after

    updated = MEDIA_TAG.sub(replace, original)
    if updated != original:
        html_path.write_text(updated, encoding="utf-8")

    return updated_tags


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    total_tags = 0
    total_files = 0

    for html_path in sorted(repo_root.rglob("*.html")):
        changed = update_html_file(html_path, repo_root)
        if changed:
            total_tags += changed
            total_files += 1
            print(f"{html_path.relative_to(repo_root)}: {changed} media tags")

    print(f"Updated {total_tags} media tags in {total_files} HTML files.")


if __name__ == "__main__":
    main()
