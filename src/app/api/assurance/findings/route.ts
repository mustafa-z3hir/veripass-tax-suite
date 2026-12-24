import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const CreateFindingSchema = z.object({
  engagementId: z.string().min(1),
  entityType: z.string().min(1).default("InvoiceLine"),
  entityId: z.string().min(1),
  severity: z.enum(["OBSERVATION", "MINOR", "MAJOR", "CRITICAL"]),
  title: z.string().min(3).max(200),
  description: z.string().min(5).max(2000),
  capaAction: z.string().max(1000).optional(),
});

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "DATA_READ");

    const [engagements, findings] = await Promise.all([
      prisma.assuranceEngagement.findMany({
        where: { tenantId: ctx.tenant.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditFinding.findMany({
        where: { tenantId: ctx.tenant.id },
        include: { author: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ engagements, findings });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "ASSURANCE_FINDING_WRITE");

    const body = CreateFindingSchema.parse(await req.json());
    const engagement = await prisma.assuranceEngagement.findFirst({
      where: { id: body.engagementId, tenantId: ctx.tenant.id },
    });
    if (!engagement) {
      return NextResponse.json({ error: "Güvence denetimi görevi bulunamadı." }, { status: 404 });
    }

    const finding = await prisma.$transaction(async (tx) => {
      const created = await tx.auditFinding.create({
        data: {
          tenantId: ctx.tenant.id,
          engagementId: engagement.id,
          authorId: ctx.user.id,
          entityType: body.entityType,
          entityId: body.entityId,
          severity: body.severity,
          title: body.title,
          description: body.description,
          capaAction: body.capaAction,
          status: "OPEN",
        },
        include: { author: { select: { fullName: true, email: true } } },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: "ASSURANCE.FINDING_OPENED",
          entityType: "AuditFinding",
          entityId: created.id,
          payload: {
            engagementCode: engagement.code,
            severity: created.severity,
            title: created.title,
          },
        },
        { tx },
      );

      return created;
    });

    return NextResponse.json({ finding }, { status: 201 });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
