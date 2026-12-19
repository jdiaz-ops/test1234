/// Genera data/postales.json: una entrada por postal (código, título, colección,
/// estilo, ciudad, departamento y destinos) a partir del catálogo y de
/// data/destinos.json. Uso: npx tsx scripts/generar-postales.ts
import { writeFileSync } from "node:fs";
import { construirPostales } from "../src/lib/palmera-postales";

writeFileSync("data/postales.json", `${JSON.stringify(construirPostales(), null, 2)}\n`);
console.log("data/postales.json listo");
