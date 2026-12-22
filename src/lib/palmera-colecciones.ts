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
