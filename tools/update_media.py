#!/usr/bin/env python3
"""Update local media metadata and sketchbook dimensions before pushing."""

from __future__ import annotations

from update_html_dimensions import main as update_html_dimensions
from update_sketchbook import main as update_sketchbook


def main() -> None:
    update_sketchbook()
    update_html_dimensions()


if __name__ == "__main__":
    main()
