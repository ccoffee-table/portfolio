(() => {

  const root = new URL("../", document.currentScript.src);

  const projects = [
    ["Dreaming of the Future Again", "projects/design/womb-dreaming/"],
    ["One is Always Heading Somewhere", "projects/design/womb-heading/"],
    ["The Girls in the Red House are Singing", "projects/design/red-house/"],
    ["Killer Rack", "projects/design/killer-rack/"],
    ["People Person", "projects/design/people-person/"],
    ["Wallplanner 2026", "projects/design/wallplanner-2026/"],
    ["Aquatopialien", "projects/design/aquatopialien/"],
    ["Newtown Community Centre", "projects/design/nccc/"],
    ["Blue Jeans", "projects/clothes/blue-jeans/"],
    ["Broadfall pants", "projects/clothes/broadfall/"],
    ["Stonewashed jeans", "projects/clothes/stonewashed-jeans/"],
  ];

  const nav = document.querySelector("nav.nav");
  if (!nav) return;

  const addLink = (label, href, style = "") => {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (style) link.setAttribute("style", style);
    nav.append(link, "\n");
  };

  addLink("Axel Olsthoorn", root.href);
  projects.forEach(([label, path]) => {
    addLink(label, new URL(path, root).href);
  });
  addLink("About", "#about", "--col: 6; --x: right");
})();
