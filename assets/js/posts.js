// Every post appears as one track on the vinyl, three tracks per record.
// Add a post: append an entry here and create posts/<slug>.html with its content.
// Newest first. Dates are free text so you can write "2026-11" or "Nov 2026".
//
// An entry with href is a page of its own in the site, not a post.
// interactive: true also loads posts/<slug>.css and posts/<slug>.js, which exports mount(body).
export const posts = [
  { slug: "practice", title: "The Jazz Practice Book", date: "Dec 2026", interactive: true },
  { slug: "twinkle", title: "The Data-Driven Jazz Cookbook", date: "Dec 2026", interactive: true },
  { href: "solos.html", title: "Solos by great players", date: "Dec 2026" },
];
