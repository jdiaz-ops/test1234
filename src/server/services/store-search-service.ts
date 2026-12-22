import { prisma } from "@/lib/prisma";
import { normalizeSearch } from "@/lib/search-terms";

/// Anota una búsqueda sin resultados (una fila por palabra, con cuántas veces). No guarda quién la hizo.
export async function logEmptySearch(brandId: string, query: string): Promise<void> {
  const term = normalizeSearch(query).slice(0, 60);
  if (term.length < 3) return;
  try {
    await prisma.storeSearchTerm.upsert({
      where: { brandId_term: { brandId, term } },
      create: { brandId, term },
      update: { count: { increment: 1 }, lastAt: new Date() },
    });
  } catch {
    // Anotar es un extra: nunca debe romper la búsqueda.
  }
}

export type SearchRequestInput = { term: string; idea?: string; email?: string; consent?: boolean };

/// Guarda lo que dejó alguien cuando no encontró lo que buscaba. El correo es opcional y solo se guarda
/// si aceptó que le avisen.
export async function createSearchRequest(brandId: string, input: SearchRequestInput) {
  const email = input.email?.trim().toLowerCase() || null;
  const withEmail = Boolean(email && input.consent);
  return prisma.storeSearchRequest.create({
    data: {
      brandId,
      term: input.term.trim().slice(0, 80),
      idea: input.idea?.trim().slice(0, 500) || null,
      email: withEmail ? email : null,
      consentAt: withEmail ? new Date() : null,
    },
    select: { id: true },
  });
}
