(() => {
  const container = document.querySelector(".sketchbook");
  if (!container) return;

  const root = new URL("../", document.currentScript.src);
  const imageBase = new URL("sketchbook/", root);
  const groupSpecs = Array.isArray(window.SKETCHBOOK_GROUPS)
    ? window.SKETCHBOOK_GROUPS
    : [];
  if (!groupSpecs.length) return;

  const videoExtensions = new Set([".mp4", ".webm", ".mov", ".m4v"]);
  const nearAttemptLimit = 900;
  const growAttemptLimit = 500;

  // A hidden element lets the browser resolve CSS lengths (px, %, vw, rem,
  // calc(), etc.) to pixels. Percentages resolve against the page width.
  const gapProbeFrame = document.createElement("div");
  gapProbeFrame.setAttribute("aria-hidden", "true");
  gapProbeFrame.style.cssText =
    "position:fixed;left:0;top:0;width:100%;height:0;overflow:hidden;visibility:hidden;pointer-events:none;";

  const gapProbe = document.createElement("div");
  gapProbe.style.cssText = "width:0;height:0;";
  gapProbeFrame.append(gapProbe);

  const angleProbe = document.createElement("div");
  angleProbe.style.cssText = "width:0;height:0;";
  gapProbeFrame.append(angleProbe);
  container.append(gapProbeFrame);

  const resolveGap = (value, fallback) => {
    const cssValue = value.trim();
    if (
      !cssValue ||
      (typeof CSS !== "undefined" && !CSS.supports("width", cssValue))
    ) {
      return fallback;
    }

    gapProbe.style.width = cssValue;
    const pixels = parseFloat(getComputedStyle(gapProbe).width);
    return Number.isFinite(pixels) ? pixels : fallback;
  };

  const getGapLimits = () => {
    const computed = getComputedStyle(container);
    const minGap = resolveGap(
      computed.getPropertyValue("--sketchbook-gap-min"),
      window.innerWidth * 0.001
    );
    const maxGap = resolveGap(
      computed.getPropertyValue("--sketchbook-gap-max"),
      window.innerWidth * 0.05
    );

    // Mixed units can invert the range at narrow viewport sizes.
    return { minGap, maxGap: Math.max(minGap, maxGap) };
  };

  const resolveAngle = (value, fallback) => {
    const cssValue = value.trim();
    if (
      !cssValue ||
      (typeof CSS !== "undefined" &&
        !CSS.supports("transform", `rotate(${cssValue})`))
    ) {
      return fallback;
    }

    angleProbe.style.transform = `rotate(${cssValue})`;
    const transform = getComputedStyle(angleProbe).transform;
    if (transform === "none") return 0;

    const matrix = transform.match(/^matrix\(([^)]+)\)$/);
    if (!matrix) return fallback;

    const values = matrix[1].split(",").map(Number);
    return Math.abs((Math.atan2(values[1], values[0]) * 180) / Math.PI);
  };

  const getRotationMax = () =>
    resolveAngle(
      getComputedStyle(container).getPropertyValue("--sketchbook-rotation-max"),
      3
    );

  const shuffle = (items) => {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  };

  const humanize = (filename) =>
    filename
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const loadMedia = (filename) => {
    const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
    const isVideo = videoExtensions.has(extension);
    const media = document.createElement(isVideo ? "video" : "img");
    const label = humanize(filename);

    if (isVideo) {
      media.muted = true;
      media.defaultMuted = true;
      media.autoplay = true;
      media.loop = true;
      media.playsInline = true;
      media.setAttribute("playsinline", "");
      media.preload = "metadata";
      media.setAttribute("aria-label", label);
    } else {
      media.alt = label;
      media.draggable = false;
    }

    media.src = new URL(filename, imageBase).href;
    container.append(media);

    return new Promise((resolve) => {
      if (isVideo) {
        const finish = () => {
          if (media.videoWidth > 0) {
            resolve(media);
          } else {
            media.remove();
            resolve(null);
          }
        };
        if (media.readyState >= 1) {
          finish();
          return;
        }
        media.addEventListener("loadedmetadata", finish, { once: true });
        media.addEventListener("error", () => {
          media.remove();
          resolve(null);
        }, { once: true });
        return;
      }

      if (media.complete) {
        if (media.naturalWidth > 0) {
          resolve(media);
        } else {
          media.remove();
          resolve(null);
        }
        return;
      }
      media.addEventListener("load", () => resolve(media), { once: true });
      media.addEventListener("error", () => {
        media.remove();
        resolve(null);
      }, { once: true });
    });
  };

  const groups = groupSpecs.map((group) => ({
    key: group.key,
    images: group.files.map((filename) => loadMedia(filename)),
  }));

  const layout = (loadedGroups) => {
    const viewportWidth = window.innerWidth;
    const { minGap, maxGap } = getGapLimits();
    const rotationMax = getRotationMax();
    const availableWidth = container.clientWidth;
    const mediaState = new Map();
    let maxItemHeight = 0;

    for (const group of loadedGroups) {
      for (const img of group.images) {
        const angle = (Math.random() * 2 - 1) * rotationMax;
        const radians = (angle * Math.PI) / 180;
        const width = img.offsetWidth;
        const height = img.offsetHeight;
        const cos = Math.abs(Math.cos(radians));
        const sin = Math.abs(Math.sin(radians));
        const boxWidth = width * cos + height * sin;
        const boxHeight = width * sin + height * cos;

        mediaState.set(img, { angle, width, height, boxWidth, boxHeight });
        maxItemHeight = Math.max(maxItemHeight, boxHeight);
      }
    }

    const placed = [];

    const clearsOtherImages = (x, y, width, height) =>
      placed.every(
        (other) =>
          x + width + minGap <= other.x ||
          other.x + other.width + minGap <= x ||
          y + height + minGap <= other.y ||
          other.y + other.height + minGap <= y
      );

    const isNearImage = (x, y, width, height, other) =>
      x < other.x + other.width + maxGap &&
      x + width + maxGap > other.x &&
      y < other.y + other.height + maxGap &&
      y + height + maxGap > other.y;

    const isNearAnyImage = (x, y, width, height) =>
      placed.some((other) => isNearImage(x, y, width, height, other));

    let pageHeight = Math.max(window.innerHeight, maxItemHeight);
    let contentBottom = 0;

    for (const group of loadedGroups) {
      let previous = null;

      for (const img of group.images) {
        const { angle, width, height, boxWidth, boxHeight } =
          mediaState.get(img);
        let fallback = null;
        let attempts = 0;
        let targetOnly = Boolean(previous);
        let failedGrowths = 0;

        // Make room below the previous group member before sampling, so a
        // chain is not cut off merely by the current page height.
        if (previous) {
          pageHeight = Math.max(
            pageHeight,
            previous.y + previous.height + boxHeight + maxGap
          );
        }

        const place = (boxX, boxY) => {
          img.style.left = `${boxX + (boxWidth - width) / 2}px`;
          img.style.top = `${boxY + (boxHeight - height) / 2}px`;
          img.style.transform = `rotate(${angle}deg)`;

          const entry = {
            img,
            x: boxX,
            y: boxY,
            width: boxWidth,
            height: boxHeight,
            mediaHeight: height,
          };
          img._layoutBox = entry;
          placed.push(entry);
          contentBottom = Math.max(contentBottom, boxY + boxHeight);
          return entry;
        };

        // Start each later multi-image group in a fresh band below the
        // existing composition, so its chain has room to stay together.
        if (!previous && group.images.length > 1 && placed.length) {
          const gap = minGap + Math.random() * (maxGap - minGap);
          const x = Math.random() * Math.max(0, availableWidth - boxWidth);
          const y = contentBottom + gap;
          pageHeight = Math.max(pageHeight, y + boxHeight);
          previous = place(x, y);
          continue;
        }

        while (true) {
          if (attempts >= growAttemptLimit) {
            attempts = 0;
            fallback = null;
            pageHeight += Math.max(160, viewportWidth * 0.12);

            if (targetOnly) {
              failedGrowths += 1;
              if (failedGrowths >= 8) targetOnly = false;
            }
          }

          let xMin = 0;
          let xMax = Math.max(0, availableWidth - boxWidth);
          let yMin = 0;
          let yMax = Math.max(0, pageHeight - boxHeight);

          // Group members target the previous image in their group.
          // Full-page sampling is only used if three growth attempts fail.
          if (targetOnly && previous) {
            xMin = Math.max(0, previous.x - boxWidth - maxGap);
            xMax = Math.min(xMax, previous.x + previous.width + maxGap);
            yMin = Math.max(0, previous.y - boxHeight - maxGap);
            yMax = Math.min(yMax, previous.y + previous.height + maxGap);
          }

          const x = xMin + Math.random() * Math.max(0, xMax - xMin);
          const y = yMin + Math.random() * Math.max(0, yMax - yMin);
          attempts += 1;

          if (!clearsOtherImages(x, y, boxWidth, boxHeight)) continue;

          let isNear = false;
          if (!placed.length) {
            isNear = true;
          } else if (previous) {
            isNear = isNearImage(x, y, boxWidth, boxHeight, previous);
          } else {
            isNear = isNearAnyImage(x, y, boxWidth, boxHeight);
          }

          if (isNear) {
            previous = place(x, y);
            break;
          }

          if (!fallback) fallback = { x, y };

          if (attempts >= nearAttemptLimit && fallback) {
            previous = place(fallback.x, fallback.y);
            break;
          }
        }
      }
    }

    // Trim the empty space above the composition so the topmost image
    // sits exactly against the page's top margin.
    if (placed.length) {
      const topEdge = Math.min(...placed.map((entry) => entry.y));
      if (topEdge > 0) {
        for (const entry of placed) {
          entry.y -= topEdge;
          const verticalOffset = (entry.height - entry.mediaHeight) / 2;
          entry.img.style.top = `${entry.y + verticalOffset}px`;
        }
        contentBottom -= topEdge;
      }
    }

    container.style.height = `${Math.ceil(contentBottom)}px`;
  };

  const groupsStayTogether = (loadedGroups) => {
    const { maxGap } = getGapLimits();

    return loadedGroups.every((group) =>
      group.images.every((img, index) => {
        if (index === 0) return true;

        const previous = group.images[index - 1];
        const currentBox = img._layoutBox;
        const previousBox = previous._layoutBox;
        if (!currentBox || !previousBox) return false;

        return (
          currentBox.x < previousBox.x + previousBox.width + maxGap &&
          currentBox.x + currentBox.width + maxGap > previousBox.x &&
          currentBox.y < previousBox.y + previousBox.height + maxGap &&
          currentBox.y + currentBox.height + maxGap > previousBox.y
        );
      })
    );
  };

  const layoutWithRetries = (loadedGroups) => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      layout(loadedGroups);
      if (groupsStayTogether(loadedGroups)) break;
    }
  };

  (async () => {
    const loadedGroups = (
      await Promise.all(
        groups.map(async (group) => ({
          key: group.key,
          images: (await Promise.all(group.images)).filter(Boolean),
        }))
      )
    ).filter((group) => group.images.length);

    if (!loadedGroups.length) return;

    // Wait one frame so the CSS size caps have been applied before measuring.
    await new Promise((resolve) => requestAnimationFrame(resolve));

    // Shuffle all groups, then place multi-image groups first so their
    // members have room to stay together.
    shuffle(loadedGroups);
    loadedGroups.sort((a, b) => Number(b.images.length > 1) - Number(a.images.length > 1));

    layoutWithRetries(loadedGroups);
    container.classList.add("is-ready");

    let resizeFrame = null;
    window.addEventListener("resize", () => {
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = null;
        layoutWithRetries(loadedGroups);
      });
    });
  })();
})();
