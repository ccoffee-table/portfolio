(() => {

  const root = new URL("../", document.currentScript.src);

  const sections = [
    {
      title: "Design",
      projects: [
        ["Dreaming of the Future Again", "projects/design/womb-dreaming/"],
        ["One is Always Heading Somewhere", "projects/design/womb-heading/"],
        ["The Girls in the Red House are Singing", "projects/design/red-house/"],
        ["Killer Rack", "projects/design/killer-rack/"],
        ["People Person", "projects/design/people-person/"],
        ["Wallplanner 2026", "projects/design/wallplanner-2026/"],
        ["Aquatopialien", "projects/design/aquatopialien/"],
        ["Newtown Community Centre", "projects/design/nccc/"],
      ],
    },
    {
      title: "Clothes",
      projects: [
        ["Blue jeans", "projects/clothes/blue-jeans/"],
        ["Broadfall pants", "projects/clothes/broadfall/"],
        ["Stonewashed jeans", "projects/clothes/stonewashed-jeans/"],
        ["Grey trousers", "projects/clothes/grey-trousers/"],
        ["Denim jacket", "projects/clothes/denim-jacket/"],
      ],
    },
  ];

  const nav = document.querySelector("nav.nav");
  if (!nav) return;

  const add = (element) => nav.append(element, "\n");

  const addLink = (label, href, className = "") => {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (className) link.classList.add(className);
    add(link);
  };

  const addHeading = (label) => {
    const heading = document.createElement("span");
    heading.className = "nav-heading";
    heading.textContent = label;
    add(heading);
  };

  addLink("Axel Olsthoorn", root.href, "nav-home");

  sections.forEach((section) => {
    addHeading(section.title);
    section.projects.forEach(([label, path]) => {
      addLink(label, new URL(path, root).href);
    });
  });

  addLink("About", "#about", "nav-about");
  addLink("Sketchbook", new URL("sketchbook/", root).href, "nav-sketchbook");
})();
