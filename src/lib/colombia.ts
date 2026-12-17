// Departamentos de Colombia y sus principales ciudades/municipios. Se usa para que el negocio
// elija su región (Ajustes) y para el filtro de "Tiendas cercanas". Si la ciudad del negocio no
// está en la lista, se puede escribir a mano. Mantener igual a mobile/lib/core/colombia.dart.

export const COLOMBIA_REGIONS: { department: string; cities: string[] }[] = [
  { department: "Amazonas", cities: ["Leticia", "Puerto Nariño"] },
  { department: "Antioquia", cities: ["Medellín", "Bello", "Itagüí", "Envigado", "Sabaneta", "La Estrella", "Caldas", "Copacabana", "Girardota", "Barbosa", "Rionegro", "Marinilla", "La Ceja", "El Retiro", "Guarne", "El Carmen de Viboral", "Apartadó", "Turbo", "Caucasia", "Santa Fe de Antioquia", "Jardín", "Jericó", "Guatapé", "Santa Rosa de Osos", "Yarumal"] },
  { department: "Arauca", cities: ["Arauca", "Saravena", "Tame"] },
  { department: "Atlántico", cities: ["Barranquilla", "Soledad", "Malambo", "Puerto Colombia", "Galapa", "Sabanalarga", "Baranoa"] },
  { department: "Bogotá D.C.", cities: ["Bogotá"] },
  { department: "Bolívar", cities: ["Cartagena", "Magangué", "Turbaco", "Arjona", "El Carmen de Bolívar", "Mompox"] },
  { department: "Boyacá", cities: ["Tunja", "Duitama", "Sogamoso", "Chiquinquirá", "Paipa", "Villa de Leyva", "Puerto Boyacá"] },
  { department: "Caldas", cities: ["Manizales", "Villamaría", "La Dorada", "Chinchiná", "Riosucio", "Anserma"] },
  { department: "Caquetá", cities: ["Florencia", "San Vicente del Caguán"] },
  { department: "Casanare", cities: ["Yopal", "Aguazul", "Villanueva", "Paz de Ariporo"] },
  { department: "Cauca", cities: ["Popayán", "Santander de Quilichao", "Puerto Tejada", "Patía"] },
  { department: "Cesar", cities: ["Valledupar", "Aguachica", "Agustín Codazzi", "Bosconia"] },
  { department: "Chocó", cities: ["Quibdó", "Istmina", "Bahía Solano", "Nuquí"] },
  { department: "Córdoba", cities: ["Montería", "Cereté", "Sahagún", "Lorica", "Montelíbano", "Planeta Rica"] },
  { department: "Cundinamarca", cities: ["Soacha", "Chía", "Zipaquirá", "Facatativá", "Fusagasugá", "Girardot", "Mosquera", "Madrid", "Funza", "Cajicá", "Tocancipá", "Sopó", "La Calera", "Cota", "Tenjo", "Tabio", "Villeta", "La Mesa", "Anapoima", "Ubaté"] },
  { department: "Guainía", cities: ["Inírida"] },
  { department: "Guaviare", cities: ["San José del Guaviare"] },
  { department: "Huila", cities: ["Neiva", "Pitalito", "Garzón", "La Plata"] },
  { department: "La Guajira", cities: ["Riohacha", "Maicao", "Uribia", "San Juan del Cesar", "Fonseca"] },
  { department: "Magdalena", cities: ["Santa Marta", "Ciénaga", "Fundación", "El Banco", "Zona Bananera"] },
  { department: "Meta", cities: ["Villavicencio", "Acacías", "Granada", "Puerto López", "Restrepo"] },
  { department: "Nariño", cities: ["Pasto", "Tumaco", "Ipiales", "Túquerres"] },
  { department: "Norte de Santander", cities: ["Cúcuta", "Ocaña", "Villa del Rosario", "Los Patios", "Pamplona"] },
  { department: "Putumayo", cities: ["Mocoa", "Puerto Asís", "Orito"] },
  { department: "Quindío", cities: ["Armenia", "Calarcá", "Montenegro", "La Tebaida", "Quimbaya", "Circasia", "Salento", "Filandia"] },
  { department: "Risaralda", cities: ["Pereira", "Dosquebradas", "Santa Rosa de Cabal", "La Virginia"] },
  { department: "San Andrés y Providencia", cities: ["San Andrés", "Providencia"] },
  { department: "Santander", cities: ["Bucaramanga", "Floridablanca", "Girón", "Piedecuesta", "Barrancabermeja", "San Gil", "Socorro", "Barichara"] },
  { department: "Sucre", cities: ["Sincelejo", "Corozal", "Sampués", "Tolú", "Coveñas"] },
  { department: "Tolima", cities: ["Ibagué", "Espinal", "Melgar", "Honda", "Chaparral", "Mariquita"] },
  { department: "Valle del Cauca", cities: ["Cali", "Palmira", "Buenaventura", "Tuluá", "Buga", "Cartago", "Jamundí", "Yumbo", "Candelaria", "Florida", "Sevilla", "Zarzal", "Roldanillo"] },
  { department: "Vaupés", cities: ["Mitú"] },
  { department: "Vichada", cities: ["Puerto Carreño"] },
]

export const COLOMBIA_DEPARTMENTS = COLOMBIA_REGIONS.map((r) => r.department)

export function citiesOf(department: string | null | undefined): string[] {
  return COLOMBIA_REGIONS.find((r) => r.department === department)?.cities ?? []
}

export function isColombianDepartment(value: unknown): value is string {
  return typeof value === 'string' && COLOMBIA_DEPARTMENTS.includes(value)
}
