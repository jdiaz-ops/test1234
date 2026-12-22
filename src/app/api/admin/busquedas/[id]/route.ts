import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

/// Cambia el estado de una idea que dejaron en el buscador (nueva, en estudio, hecha).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { id } = await params;
  const body = z.object({ status: z.enum(["NEW", "STUDYING", "DONE"]) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Estado inválido." }, { status: 400 });
  await prisma.storeSearchRequest.update({ where: { id }, data: { status: body.data.status } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
