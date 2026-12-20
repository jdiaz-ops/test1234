import { describe, expect, it } from "vitest";
import { r2Config, r2PublicHost, signR2Put } from "@/lib/r2";
import { isExternalImageUrl } from "@/server/services/image-rehost-service";

const env = {
  R2_ACCOUNT_ID: "acc",
  R2_ACCESS_KEY_ID: "key",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET: "palmeraviajera",
  R2_PUBLIC_URL: "https://pub-abc.r2.dev/",
};

describe("R2", () => {
  it("solo se activa con las 5 variables", () => {
    expect(r2Config({})).toBeNull();
    expect(r2Config({ ...env, R2_BUCKET: "" })).toBeNull();
    expect(r2Config(env)?.publicUrl).toBe("https://pub-abc.r2.dev");
  });

  it("firma la subida con host, ruta y cabeceras esperadas", () => {
    const cfg = r2Config(env)!;
    const { url, headers } = signR2Put(cfg, "marcas/x/fotos/a b.webp", Buffer.from("hola"), "image/webp", new Date("2026-12-20T10:00:00Z"));
    expect(url).toBe("https://acc.r2.cloudflarestorage.com/palmeraviajera/marcas/x/fotos/a%20b.webp");
    expect(headers["x-amz-date"]).toBe("20261220T100000Z");
    expect(headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=key\/20261220\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  });

  it("las fotos del dominio público de R2 cuentan como propias", () => {
    process.env.R2_PUBLIC_URL = "https://pub-abc.r2.dev";
    expect(r2PublicHost()).toBe("pub-abc.r2.dev");
    expect(isExternalImageUrl("https://pub-abc.r2.dev/marcas/x.webp")).toBe(false);
    expect(isExternalImageUrl("https://raw.githubusercontent.com/a/b.png")).toBe(true);
    delete process.env.R2_PUBLIC_URL;
  });
});
