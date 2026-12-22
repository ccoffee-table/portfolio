(() => {
  const container = document.querySelector(".sketchbook");
  if (!container) return;

  const groups = Array.isArray(window.SKETCHBOOK_GROUPS)
    ? [...window.SKETCHBOOK_GROUPS]
    : [];
  if (!groups.length) return;

  const imageBase = new URL("../sketchbook/media/", document.currentScript.src);
  const videoFile = /\.(mp4|webm|mov|m4v)$/i;
  const parallelGroups = 4;

  for (let i = groups.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [groups[i], groups[j]] = [groups[j], groups[i]];
  }

  // Resolves any CSS length (px, vw, rem, clamp(), ...) to pixels.
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;height:0;";
  container.style.position = "relative";
  container.append(probe);

  const cssPixels = (name, fallback) => {
    probe.style.width = `var(${name}, ${fallback})`;
    return probe.getBoundingClientRect().width;
  };

  const bin = 4; // horizontal resolution of the height map, in px
  const tries = 40; // random positions tested per item
  let settings;
  let skyline; // lowest occupied point in each 4px slice of the page
  let owners; // which item is lowest in each slice
  let previous = null;
  let bottom = 0;
  const placed = [];
  let recent = []; // boxes of the last few items on the page

  const reset = () => {
    const width = container.clientWidth;
    const minGap = cssPixels("--sketchbook-gap-min", "0.1vw");
    const maxGap = Math.max(minGap, cssPixels("--sketchbook-gap-max", "5vw"));
    const rotation = parseFloat(
      getComputedStyle(container).getPropertyValue("--sketchbook-rotation-max")
    );

    settings = {
      width,
      minGap,
      maxGap,
      rotation: Number.isFinite(rotation) ? rotation : 3,
    };
    skyline = new Float32Array(Math.ceil(width / bin) + 1);
    owners = new Array(skyline.length);
    previous = null;
    recent = [];
    bottom = 0;
  };

  // "Drops" an item at many random spots and keeps one of the best.
  const place = (item) => {
    const { width: pageWidth, minGap, maxGap, rotation } = settings;
    const width = item.media.offsetWidth; // size comes from your CSS
    const height = item.media.offsetHeight;
    const angle = item.angleSeed * rotation;
    const cos = Math.cos((angle * Math.PI) / 180);
    const sin = Math.abs(Math.sin((angle * Math.PI) / 180));
    const boxWidth = width * cos + height * sin;
    const boxHeight = width * sin + height * cos;
    const room = Math.max(0, pageWidth - boxWidth);
    // Chosen once, before searching, so picking a spot can't favour small gaps.
    const randomGap = () => minGap + Math.random() * (maxGap - minGap);
    const gapX = randomGap();
    const gapY = randomGap();
    const near = previous && previous.group === item.group ? previous : null;

    // Random spots, plus spots right beside recent items.
    const candidates = [];
    for (let i = 0; i < tries; i += 1) candidates.push(Math.random() * room);
    for (const other of recent) {
      candidates.push(other.x + other.width + gapX + bin);
      candidates.push(other.x - boxWidth - gapX - bin);
    }
    if (near) candidates.push(near.x);

    let best = null;
    for (const candidate of candidates) {
      const x = Math.min(room, Math.max(0, candidate));
      const first = Math.max(0, Math.floor((x - gapX) / bin));
      const last = Math.min(
        skyline.length,
        Math.ceil((x + boxWidth + gapX) / bin)
      );

      let floor = 0;
      let sum = 0;
      let support; // the item this one would sit under
      for (let i = first; i < last; i += 1) {
        if (skyline[i] > floor) {
          floor = skyline[i];
          support = owners[i];
        }
        sum += skyline[i];
      }

      let y = floor ? floor + gapY : Math.random() * maxGap;
      if (!recent.length) y = 0;
      if (near) y = Math.max(y, near.y - boxHeight / 2);

      // Prefer high up with little empty space underneath, plus some chance.
      const hole = floor - sum / (last - first);
      // 1 when centred under the item above (which reads as a column),
      // falling to 0 once it's offset by 40% or more.
      let aligned = 0;
      if (support) {
        const offset = Math.abs(x + boxWidth / 2 - support.centre);
        aligned = Math.max(0, 1 - offset / (0.4 * boxWidth));
      }

      let score =
        floor +
        hole * 0.5 +
        aligned * maxGap * 2 +
        Math.random() * maxGap * 2;

      // Keep members of a group beside each other.
      if (
        near &&
        (x > near.x + near.width + maxGap ||
          x + boxWidth + maxGap < near.x ||
          y > near.y + near.height + maxGap)
      ) {
        score += 1e7;
      }

      if (!best || score < best.score) best = { x, y, score };
    }

    const { x, y } = best;
    const box = { centre: x + boxWidth / 2 };
    const end = Math.min(skyline.length, Math.ceil((x + boxWidth) / bin));
    for (let i = Math.floor(x / bin); i < end; i += 1) {
      skyline[i] = y + boxHeight;
      owners[i] = box;
    }

    Object.assign(item.media.style, {
      left: `${x + (boxWidth - width) / 2}px`,
      top: `${y + (boxHeight - height) / 2}px`,
      transform: `rotate(${angle}deg)`,
      visibility: "visible",
    });

    recent = [...recent.slice(-11), { x, width: boxWidth }];
    previous = { group: item.group, x, y, width: boxWidth, height: boxHeight };
    bottom = Math.max(bottom, y + boxHeight);
    container.style.height = `${Math.ceil(bottom)}px`;
  };

  // Videos only play (and keep downloading) while on or near the screen.
  const videoObserver = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) target.play().catch(() => {});
        else target.pause();
      }
    },
    { rootMargin: "200px" }
  );

  const labelFor = (filename) =>
    filename
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const placeholderSource = (width, height) =>
    `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"></svg>`
    )}`;

  const loadPlaceholder = (spec, filename) =>
    new Promise((resolve) => {
      const dimensions = spec.dimensions?.[filename];
      if (!dimensions) {
        console.warn(
          `Missing dimensions for ${filename}; run the media update task.`
        );
        resolve(null);
        return;
      }

      const media = document.createElement("img");
      media.alt = "";
      media.setAttribute("aria-hidden", "true");
      media.draggable = false;
      media.style.position = "absolute";
      media.style.left = media.style.top = "0";
      media.style.visibility = "hidden";

      const color = spec.colors?.[filename];
      if (color) media.style.setProperty("--preload-color", color);

      media.addEventListener(
        "load",
        () => {
          resolve({
            media,
            filename,
            group: spec,
          });
        },
        { once: true }
      );
      media.addEventListener(
        "error",
        () => {
          media.remove();
          resolve(null);
        },
        { once: true }
      );

      media.src = placeholderSource(dimensions.width, dimensions.height);
      container.append(media);
    });

  const replacePlaceholder = (item, media) => {
    media.style.cssText = item.media.style.cssText;
    media.classList.add("is-loaded");
    item.media.replaceWith(media);
    item.media = media;
  };

  const loadFinal = async (item) => {
    const { filename } = item;
    const label = labelFor(filename);
    const url = new URL(filename, imageBase).href;

    if (videoFile.test(filename)) {
      const video = document.createElement("video");
      video.muted = video.defaultMuted = true;
      video.loop = video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "metadata";
      video.setAttribute("aria-label", label);

      const loaded = await new Promise((resolve) => {
        video.addEventListener(
          "loadedmetadata",
          () => resolve(true),
          { once: true }
        );
        video.addEventListener("error", () => resolve(false), { once: true });
        video.src = url;
      });
      if (!loaded) return;

      replacePlaceholder(item, video);
      videoObserver.observe(video);
      return;
    }

    const image = new Image();
    image.alt = label;
    image.draggable = false;
    image.decoding = "async";

    const loaded = await new Promise((resolve) => {
      image.addEventListener("load", () => resolve(true), { once: true });
      image.addEventListener("error", () => resolve(false), { once: true });
      image.src = url;
    });
    if (!loaded) return;

    if (typeof image.decode === "function") {
      try {
        await image.decode();
      } catch {
        // The image has loaded; display it even if decode() rejects.
      }
    }

    replacePlaceholder(item, image);
  };

  reset();
  container.classList.add("is-ready");

  (async () => {
    const itemGroups = (
      await Promise.all(
        groups.map(async (spec) => ({
          spec,
          items: (
            await Promise.all(
              spec.files.map((filename) => loadPlaceholder(spec, filename))
            )
          ).filter(Boolean),
        }))
      )
    ).filter((group) => group.items.length);

    for (const group of itemGroups) {
      for (const item of group.items) {
        item.angleSeed = Math.random() * 2 - 1;
        place(item);
        placed.push(item);
      }
    }

    const queue = itemGroups.slice();
    const loadNext = async () => {
      while (queue.length) {
        const group = queue.shift();
        await Promise.all(group.items.map(loadFinal));
      }
    };

    for (let i = 0; i < parallelGroups; i += 1) void loadNext();
  })();

  // Relayout only when the width changes (mobile browsers fire resize while
  // scrolling).
  let frame = null;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (container.clientWidth === settings.width) return;
      reset();
      placed.forEach(place);
    });
  });
})();