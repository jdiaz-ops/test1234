/// Textos de la página «Todas las colecciones» de La Palmera Viajera: una línea «Para…» por colección y
/// una frase por grupo del menú. Si una colección o grupo no está acá, simplemente no lleva línea.
export const COLECCION_LINEAS: Record<string, string> = {
  Vírgenes: "Para una mesa de noche con fe",
  "Santuarios e iglesias": "Para quien te cuida",
  Navidad: "Para colgar en diciembre",
  "Objetos de devoción": "Para tu altar",
  Aves: "Para una pared que canta",
  Flores: "Para darle color a un rincón",
  "Mar y aguas": "Para respirar hondo en casa",
  "Árboles y palmas": "Para un rincón con sombra",
  Mariposas: "Para que vuele el color",
  Mamíferos: "Para el cuarto de los niños",
  "Reptiles y anfibios": "Para los curiosos de la selva",
  "Agua dulce y mar": "Para mirar el agua de cerca",
  "Frutas, café y cacao": "Para la cocina",
  "Santa Marta Clásica": "Para recordar tu viaje",
  Cartagena: "Para volver a la ciudad amurallada",
  Bogotá: "Para recordar la capital",
  Medellín: "Para recordar la eterna primavera",
  "Eje Cafetero": "Para un paisaje de montaña",
  Pueblos: "Para soñar con una calle",
  "Puertas y ventanas": "Para asomarte a otro lugar",
  "Colombia Clásica": "Para quien ama el país entero",
};

export const GRUPO_FRASES: Record<string, string> = {
  Religiosas: "Fe, santuarios y Navidad",
  Naturaleza: "Plantas, aves, animales y agua",
  Destinos: "El lugar que quieres recordar, o regalar",
};

/// Nombres cortos (sin «de Colombia» ni «I») que reemplazan a los largos para que no se corten.
export const COLECCION_NOMBRES_CORTOS: Record<string, string> = {
  "Vírgenes de Colombia": "Vírgenes",
  "Aves de Colombia": "Aves",
  "Flores de Colombia": "Flores",
  "Mar y aguas de Colombia": "Mar y aguas",
  "Árboles y palmas de Colombia": "Árboles y palmas",
  "Mariposas de Colombia": "Mariposas",
  "Mamíferos de Colombia": "Mamíferos",
  "Reptiles y anfibios de Colombia": "Reptiles y anfibios",
  "Vida de agua dulce y mar de Colombia": "Agua dulce y mar",
  "Pueblos de Colombia": "Pueblos",
  "Puertas y ventanas de Colombia": "Puertas y ventanas",
  "Cartagena I": "Cartagena",
  "Bogotá I": "Bogotá",
  "Medellín I": "Medellín",
  "Eje Cafetero I": "Eje Cafetero",
  "Colombia Clásica I": "Colombia Clásica",
};

/// La fila «Colecciones enteras» de mayoristas (pedido del 2026-12-22): cada colección con su nombre corto y una frase
/// que habla de la sensación y no del precio. La clave es el nombre completo de la colección (lo que va antes del « · »
/// en el nombre del surtido).
export const SURTIDO_TARJETAS: Record<string, { nombre: string; frase: string }> = {
  "Aves de la Sierra Nevada": { nombre: "Aves de la Sierra Nevada", frase: "Para una pared que canta" },
  "Aves emblemáticas de Colombia": { nombre: "Aves emblemáticas", frase: "Para las aves que todos reconocen" },
  "Aves del Caribe": { nombre: "Aves del Caribe", frase: "Para soñar con la brisa del mar" },
  "Colibrí y su flor": { nombre: "Colibrí y su flor", frase: "Para mirar volar un instante" },
  "Mamíferos de Colombia": { nombre: "Mamíferos", frase: "Para el cuarto de los niños" },
  "Reptiles y anfibios de Colombia": { nombre: "Reptiles y anfibios", frase: "Para los curiosos de la selva" },
  "Vida de agua dulce y mar de Colombia": { nombre: "Agua dulce y mar", frase: "Para mirar el agua de cerca" },
  "Arrecifes y vida marina": { nombre: "Arrecifes y vida marina", frase: "Para respirar hondo en casa" },
  "Aguas dulces": { nombre: "Aguas dulces", frase: "Para escuchar un río" },
  "Orquídeas de Colombia": { nombre: "Orquídeas", frase: "Para un rincón que florece" },
  "Flores tropicales": { nombre: "Flores tropicales", frase: "Para que entre el trópico" },
  "Flores de exportación y silleta": { nombre: "Flores de exportación y silleta", frase: "Para llevar un campo de flores a casa" },
  "Palmas de Colombia": { nombre: "Palmas", frase: "Para un rincón con sombra" },
  "Árboles emblemáticos": { nombre: "Árboles emblemáticos", frase: "Para quien abraza un árbol" },
  "Mariposas de Colombia": { nombre: "Mariposas", frase: "Para que vuele el color" },
  "Frutas tropicales": { nombre: "Frutas tropicales", frase: "Para una cocina que huele a fruta" },
  "Café y cacao": { nombre: "Café y cacao", frase: "Para la hora del tinto" },
  "Vírgenes de Colombia": { nombre: "Vírgenes", frase: "Para una mesa de noche con fe" },
  "Vírgenes de Colombia II": { nombre: "Vírgenes II", frase: "Para una repisa con devoción" },
  "Santuarios e iglesias I": { nombre: "Santuarios e iglesias", frase: "Para quien te cuida" },
  "Iglesias de Cartagena": { nombre: "Iglesias de Cartagena", frase: "Para escuchar las campanas de Cartagena" },
  "Mompox, Tunja y Boyacá": { nombre: "Mompox, Tunja y Boyacá", frase: "Para recorrer pueblos con campanario" },
  "Templos de Bogotá": { nombre: "Templos de Bogotá", frase: "Para recordar la fe de la capital" },
  "Objetos de devoción": { nombre: "Objetos de devoción", frase: "Para tu altar" },
  "Santa Marta Clásica": { nombre: "Santa Marta Clásica", frase: "Para recordar tu viaje" },
  "Colombia Clásica I": { nombre: "Colombia Clásica", frase: "Para quien ama el país entero" },
  "Cartagena I": { nombre: "Cartagena", frase: "Para volver a la ciudad amurallada" },
  "Bogotá I": { nombre: "Bogotá", frase: "Para recordar la capital" },
  "Medellín I": { nombre: "Medellín", frase: "Para recordar la eterna primavera" },
  "Eje Cafetero I": { nombre: "Eje Cafetero", frase: "Para un paisaje de montaña" },
  "Pueblos I: Boyacá y Santander": { nombre: "Pueblos I", frase: "Para soñar con una calle" },
  "Pueblos II: Antioquia y Eje Cafetero": { nombre: "Pueblos II", frase: "Para una plaza con café" },
  "Puertas y ventanas I: Caribe": { nombre: "Puertas y ventanas I", frase: "Para asomarte al Caribe" },
  "Puertas y ventanas II: Andes": { nombre: "Puertas y ventanas II", frase: "Para asomarte a la montaña" },
};

/// Nombre y frase de la tarjeta de una colección entera; si no está en la lista, su nombre tal cual y sin frase.
export function surtidoTarjeta(coleccion: string | null | undefined): { nombre: string; frase: string | null } {
  const found = coleccion ? SURTIDO_TARJETAS[coleccion] : undefined;
  return found ?? { nombre: coleccion ?? "", frase: null };
}
