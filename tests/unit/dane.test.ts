import { describe, expect, it } from "vitest";
import { municipalitiesOf, resolveDaneLocation, shippingDestination } from "@/lib/dane";

describe("códigos DANE para la factura", () => {
  it("encuentra la ciudad sin importar tildes ni mayúsculas", () => {
    expect(resolveDaneLocation("Antioquia", "medellin")).toEqual({ department: "05", city: "001" });
    expect(resolveDaneLocation("Valle del Cauca", " Cali ")).toEqual({ department: "76", city: "001" });
    expect(resolveDaneLocation("Atlántico", "BARRANQUILLA")).toEqual({ department: "08", city: "001" });
  });

  it("acepta el nombre corto cuando solo puede ser un municipio", () => {
    expect(resolveDaneLocation("Bolívar", "Cartagena")).toEqual({ department: "13", city: "001" });
  });

  it("Bogotá es un solo municipio, escriban lo que escriban", () => {
    expect(resolveDaneLocation("Bogotá D.C.", "Bogota")).toEqual({ department: "11", city: "001" });
    expect(resolveDaneLocation("Bogotá D.C.", "Chapinero")).toEqual({ department: "11", city: "001" });
  });

  it("sin coincidencia segura no adivina", () => {
    expect(resolveDaneLocation("Antioquia", "Ciudad Inventada")).toBeNull();
    expect(resolveDaneLocation("Antioquia", "")).toBeNull();
    expect(resolveDaneLocation("", "Medellín")).toBeNull();
  });

  it("lista los municipios del departamento para sugerirlos", () => {
    expect(municipalitiesOf("Antioquia")).toContain("Medellín");
    expect(municipalitiesOf("Nariño")).toContain("San Andrés de Tumaco");
    expect(municipalitiesOf("Bogotá D.C.")).toEqual(["Bogotá, D.C."]);
    expect(municipalitiesOf("Antioquia")).not.toContain("Cali");
  });
});

describe("ciudad del pedido en la lista de pedidos", () => {
  it("la escribe bien, con su departamento", () => {
    expect(shippingDestination("Antioquia", "medellin")).toEqual({ city: "Medellín", region: "Antioquia" });
    expect(shippingDestination("Bolívar", "cartagena")).toEqual({ city: "Cartagena de Indias", region: "Bolívar" });
    expect(shippingDestination("Santander", "Bucaramanga, barrio Cabecera")).toEqual({ city: "Bucaramanga", region: "Santander" });
  });

  it("en Bogotá no repite el departamento", () => {
    expect(shippingDestination("Bogotá D.C.", "bogota")).toEqual({ city: "Bogotá", region: null });
    expect(shippingDestination("Bogotá D.C.", "Chapinero")).toEqual({ city: "Bogotá", region: null });
  });

  it("si no la reconoce, la deja como la escribió el comprador", () => {
    expect(shippingDestination("Antioquia", " Vereda El Salto ")).toEqual({ city: "Vereda El Salto", region: "Antioquia" });
    expect(shippingDestination(null, "Cali")).toEqual({ city: "Cali", region: null });
  });

  it("sin ciudad ni departamento no muestra nada", () => {
    expect(shippingDestination(null, null)).toBeNull();
    expect(shippingDestination("", "  ")).toBeNull();
  });
});
