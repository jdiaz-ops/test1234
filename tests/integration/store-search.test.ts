import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createSearchRequest, logEmptySearch } from "@/server/services/store-search-service";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("búsquedas de la tienda", () => {
  it("junta las búsquedas sin resultado por palabra y guarda el correo solo con permiso", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "busquedas-test" } });
    const user = await createBrandManually({ companyName: "Busquedas Test", storefrontSlug: "busquedas-test" });
    const brandId = user.brandProfile!.id;

    await logEmptySearch(brandId, "Cascadas de Caquetá");
    await logEmptySearch(brandId, "  cascadas de CAQUETA ");
    await logEmptySearch(brandId, "a"); // muy corta: no se anota
    const terms = await prisma.storeSearchTerm.findMany({ where: { brandId } });
    expect(terms).toHaveLength(1);
    expect(terms[0]).toMatchObject({ term: "cascadas de caqueta", count: 2 });

    await createSearchRequest(brandId, { term: "cascadas", email: "Ana@Example.com", consent: true });
    await createSearchRequest(brandId, { term: "cascadas", email: "otra@example.com", consent: false });
    const reqs = await prisma.storeSearchRequest.findMany({ where: { brandId }, orderBy: { createdAt: "asc" } });
    expect(reqs[0]).toMatchObject({ email: "ana@example.com", status: "NEW" });
    expect(reqs[0].consentAt).not.toBeNull();
    expect(reqs[1].email).toBeNull(); // sin permiso no se guarda el correo
  });
});
