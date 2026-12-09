import { NextResponse } from "next/server";
import { getOrder, saveReceipt } from "@/lib/store";

export const dynamic = "force-dynamic";

// Upload do comprovante Pix (imagem ou PDF).
// Com BLOB_READ_WRITE_TOKEN: guarda no Vercel Blob.
// Sem ele: guarda em base64 no banco (funciona, ocupa mais espaço).
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = Number(params.id);
    if (!Number.isFinite(id) || Math.trunc(id) <= 0) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const order = await getOrder(Math.trunc(id));
    if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const kind = String(form.get("kind") || "pagamento");
    if (!file || file.size === 0) return NextResponse.json({ error: "Escolha o arquivo do comprovante." }, { status: 400 });
    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type) && !file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Envie uma imagem ou PDF." }, { status: 400 });
    }
    let blobUrl: string | null = null;
    let dataBase64: string | null = null;
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (token) {
      const { put } = await import("@vercel/blob");
      const buf = Buffer.from(await file.arrayBuffer());
      const res = await put(`comprovantes/pedido-${params.id}-${Date.now()}-${file.name}`, buf, { access: "public", contentType: file.type, token });
      blobUrl = res.url;
    } else {
      const buf = Buffer.from(await file.arrayBuffer());
      dataBase64 = `data:${file.type};base64,${buf.toString("base64")}`;
    }
    await saveReceipt(Math.trunc(id), kind, file.name, file.type, blobUrl, dataBase64);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
