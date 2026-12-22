(() => {
  const media = document.querySelectorAll(".grid > img, .grid > video");

  for (const item of media) {
    const frame = document.createElement("div");
    frame.className = "media-frame";

    const style = item.getAttribute("style");
    if (style) frame.setAttribute("style", style);

    const color = item.getAttribute("data-preload-color");
    if (color) frame.style.setProperty("--preload-color", color);

    item.before(frame);
    frame.append(item);

    const markLoaded = () => frame.classList.add("is-loaded");

    if (item.tagName === "IMG") {
      const finish = () => {
        if (typeof item.decode === "function") {
          item.decode().then(markLoaded, markLoaded);
        } else {
          markLoaded();
        }
      };

      if (item.complete && item.naturalWidth > 0) finish();
      else item.addEventListener("load", finish, { once: true });
    } else if (item.tagName === "VIDEO") {
      if (item.readyState >= 2) markLoaded();
      else item.addEventListener("loadeddata", markLoaded, { once: true });
    }
  }
})();
