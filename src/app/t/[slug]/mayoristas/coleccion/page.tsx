import { redirect } from "next/navigation";
import { getStoreBasePath } from "@/lib/store-base-path";

/// El índice de colecciones de mayoristas es el menú de arriba: esta dirección lleva a todas las postales.
export default async function WholesaleCollectionsIndex({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`${await getStoreBasePath(slug)}/mayoristas/coleccion/todas`);
}
