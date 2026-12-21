(() => {
  const media = document.querySelectorAll(".grid > img, .grid > video");

  for (const item of media) {
    const markLoaded = () => item.classList.add("is-loaded");

    if (item.tagName === "IMG") {
      if (item.complete && item.naturalWidth > 0) markLoaded();
      else item.addEventListener("load", markLoaded, { once: true });
    } else if (item.tagName === "VIDEO") {
      if (item.readyState >= 1) markLoaded();
      else item.addEventListener("loadedmetadata", markLoaded, { once: true });
    }
  }
})();
