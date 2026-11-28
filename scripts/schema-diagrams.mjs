// Render from a fresh, empty PostgreSQL catalog. No connection string or imported data is needed.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { instance } from "@viz-js/viz";
import { pack } from "../pack.config.ts";

const db = new PGlite();
for (const file of ["db/schema.sql", ...pack.schema]) await db.exec(await readFile(file, "utf8"));
const { rows: columns } = await db.query(`
  select table_name, column_name, data_type, is_nullable from information_schema.columns
  where table_schema = 'public' order by table_name, ordinal_position`);
const { rows: constraints } = await db.query(`
  select t.relname as tbl, a.attname as col, c.contype as kind, f.relname as target,
    fa.attname as target_col
  from pg_constraint c join pg_class t on t.oid=c.conrelid
  cross join lateral unnest(c.conkey) with ordinality k(attnum, ord)
  join pg_attribute a on a.attrelid=t.oid and a.attnum=k.attnum
  left join pg_class f on f.oid=c.confrelid
  left join pg_attribute fa on fa.attrelid=f.oid and fa.attnum=c.confkey[k.ord]
  where t.relnamespace='public'::regnamespace and c.contype in ('p','f','u')
  order by tbl,col,kind,target,target_col`);
await db.close();
const viz = await instance();
const quote = JSON.stringify;
const html = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const all = new Set(columns.map(c => c.table_name));
const focus = new Set(["app_user","member","private_wearable_source","private_wearable_context"]);
for (const name of focus) if (!all.has(name)) throw new Error("Update companion diagram scope: missing " + name);

function table(name) {
  const color = name.startsWith("private_") ? "#6546a5" : "#086b96";
  const rows = columns.filter(c => c.table_name === name).map((c,i) => {
    const keys = constraints.filter(k => k.tbl === name && k.col === c.column_name);
    const labels = ["p","f","u"].filter(key => keys.some(k => k.kind === key)).map(key => ({p:"PK",f:"FK",u:"UK"})[key]);
    return `<TR><TD BGCOLOR="${i%2?"#232930":"#292f37"}" PORT="c_${html(c.column_name)}" COLSPAN="4"><TABLE BORDER="0" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3"><TR>
    <TD ALIGN="LEFT" WIDTH="52"><FONT COLOR="#ffd684" POINT-SIZE="10">${labels.join(" · ") || " "}</FONT></TD>
    <TD WIDTH="154" ALIGN="LEFT"><FONT COLOR="#eef3fa">${html(c.column_name)}</FONT></TD>
    <TD WIDTH="98" ALIGN="RIGHT"><FONT COLOR="#b8c7d9" POINT-SIZE="11">${html(c.data_type)}</FONT></TD>
    <TD WIDTH="36"><FONT COLOR="#a7bdd1" POINT-SIZE="9">${c.is_nullable==="NO"?"NN":"NULL"}</FONT></TD>
    </TR></TABLE></TD></TR>`;
  });
  return `${quote(name)} [label=<<TABLE BORDER="1" COLOR="#536170" CELLBORDER="0" CELLSPACING="0" CELLPADDING="0">
  <TR><TD COLSPAN="4" BGCOLOR="${color}" CELLPADDING="9"><FONT COLOR="white" POINT-SIZE="16"><B>${html(name)}</B></FONT></TD></TR>
  ${rows.join("\n")}</TABLE>>];`;
}

function diagram(names,title) {
  const links = constraints.filter(k => k.kind==="f" && names.has(k.tbl) && names.has(k.target)).map(k =>
    `${quote(k.target)}:${quote("c_"+k.target_col)}:e -> ${quote(k.tbl)}:${quote("c_"+k.col)}:w;`);
  const dot = `digraph schema {
    graph [bgcolor="#1a1e24", fontname="Helvetica", fontcolor="#eff6ff", fontsize=22, pad=0.45, rankdir=LR, nodesep=0.4, ranksep=0.9, splines=spline, labelloc=t, labeljust=l,
      label=< <B>${title}</B><BR ALIGN="LEFT"/><FONT POINT-SIZE="12" COLOR="#c1cfde">Blue: app tables     Purple: private data     PK: primary key     FK: foreign key     UK: unique constraint     NN: required     Edges connect referenced keys to foreign keys</FONT><BR ALIGN="LEFT"/> >];
    node [shape=plain,fontname="Helvetica",fontsize=12];
    edge [color="#9cb9ce",arrowsize=0.72,arrowhead=vee,penwidth=1.25];
    ${[...names].map(table).join("\n")}
    ${links.join("\n")}
  }`;
  return viz.renderString(dot,{format:"svg",engine:"dot"});
}

await mkdir("docs/diagrams",{recursive:true});
for (const [file,names,title] of [
  ["companion-context",focus,"Mo  /  Wearable context"],
  ["database-schema",all,"Move Together  /  PostgreSQL schema"],
]) {
  const path = `docs/diagrams/${file}.svg`;
  const svg = diagram(names,title);
  if (process.argv.includes("--check")) {
    if (await readFile(path,"utf8") !== svg) throw new Error(`Stale ${path}. Run npm run schema:diagrams.`);
  } else await writeFile(path,svg);
  console.log(`${path} · ${names.size} tables`);
}
