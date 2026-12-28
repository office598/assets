// Pfade mit Schrägstrich, so weit der Kern sie braucht.
function normalize(pfad) {
  const teile = [];
  for (const teil of pfad.split("/")) {
    if (teil === "..") teile.pop();
    else if (teil && teil !== ".") teile.push(teil);
  }
  return `${pfad.startsWith("/") ? "/" : ""}${teile.join("/")}`;
}
const join = (...teile) => normalize(teile.filter(Boolean).join("/"));
const path = {
  sep: "/",
  normalize,
  join,
  resolve: (...teile) => teile.reduce((bisher, teil) => (teil.startsWith("/") ? normalize(teil) : join(bisher, teil)), "/"),
  dirname: (pfad) => pfad.slice(0, Math.max(1, pfad.lastIndexOf("/"))),
  extname: (pfad) => /\.[^./]+$/.exec(pfad)?.[0] ?? "",
};
export default path;
