// Departamentos de Colombia y sus principales ciudades/municipios (igual a src/lib/colombia.ts).
// La ciudad del negocio se elige de la lista o se escribe a mano si no está.

const Map<String, List<String>> colombiaRegions = {
  "Amazonas": ["Leticia", "Puerto Nariño"],
  "Antioquia": ["Medellín", "Bello", "Itagüí", "Envigado", "Sabaneta", "La Estrella", "Caldas", "Copacabana", "Girardota", "Barbosa", "Rionegro", "Marinilla", "La Ceja", "El Retiro", "Guarne", "El Carmen de Viboral", "Apartadó", "Turbo", "Caucasia", "Santa Fe de Antioquia", "Jardín", "Jericó", "Guatapé", "Santa Rosa de Osos", "Yarumal"],
  "Arauca": ["Arauca", "Saravena", "Tame"],
  "Atlántico": ["Barranquilla", "Soledad", "Malambo", "Puerto Colombia", "Galapa", "Sabanalarga", "Baranoa"],
  "Bogotá D.C.": ["Bogotá"],
  "Bolívar": ["Cartagena", "Magangué", "Turbaco", "Arjona", "El Carmen de Bolívar", "Mompox"],
  "Boyacá": ["Tunja", "Duitama", "Sogamoso", "Chiquinquirá", "Paipa", "Villa de Leyva", "Puerto Boyacá"],
  "Caldas": ["Manizales", "Villamaría", "La Dorada", "Chinchiná", "Riosucio", "Anserma"],
  "Caquetá": ["Florencia", "San Vicente del Caguán"],
  "Casanare": ["Yopal", "Aguazul", "Villanueva", "Paz de Ariporo"],
  "Cauca": ["Popayán", "Santander de Quilichao", "Puerto Tejada", "Patía"],
  "Cesar": ["Valledupar", "Aguachica", "Agustín Codazzi", "Bosconia"],
  "Chocó": ["Quibdó", "Istmina", "Bahía Solano", "Nuquí"],
  "Córdoba": ["Montería", "Cereté", "Sahagún", "Lorica", "Montelíbano", "Planeta Rica"],
  "Cundinamarca": ["Soacha", "Chía", "Zipaquirá", "Facatativá", "Fusagasugá", "Girardot", "Mosquera", "Madrid", "Funza", "Cajicá", "Tocancipá", "Sopó", "La Calera", "Cota", "Tenjo", "Tabio", "Villeta", "La Mesa", "Anapoima", "Ubaté"],
  "Guainía": ["Inírida"],
  "Guaviare": ["San José del Guaviare"],
  "Huila": ["Neiva", "Pitalito", "Garzón", "La Plata"],
  "La Guajira": ["Riohacha", "Maicao", "Uribia", "San Juan del Cesar", "Fonseca"],
  "Magdalena": ["Santa Marta", "Ciénaga", "Fundación", "El Banco", "Zona Bananera"],
  "Meta": ["Villavicencio", "Acacías", "Granada", "Puerto López", "Restrepo"],
  "Nariño": ["Pasto", "Tumaco", "Ipiales", "Túquerres"],
  "Norte de Santander": ["Cúcuta", "Ocaña", "Villa del Rosario", "Los Patios", "Pamplona"],
  "Putumayo": ["Mocoa", "Puerto Asís", "Orito"],
  "Quindío": ["Armenia", "Calarcá", "Montenegro", "La Tebaida", "Quimbaya", "Circasia", "Salento", "Filandia"],
  "Risaralda": ["Pereira", "Dosquebradas", "Santa Rosa de Cabal", "La Virginia"],
  "San Andrés y Providencia": ["San Andrés", "Providencia"],
  "Santander": ["Bucaramanga", "Floridablanca", "Girón", "Piedecuesta", "Barrancabermeja", "San Gil", "Socorro", "Barichara"],
  "Sucre": ["Sincelejo", "Corozal", "Sampués", "Tolú", "Coveñas"],
  "Tolima": ["Ibagué", "Espinal", "Melgar", "Honda", "Chaparral", "Mariquita"],
  "Valle del Cauca": ["Cali", "Palmira", "Buenaventura", "Tuluá", "Buga", "Cartago", "Jamundí", "Yumbo", "Candelaria", "Florida", "Sevilla", "Zarzal", "Roldanillo"],
  "Vaupés": ["Mitú"],
  "Vichada": ["Puerto Carreño"],
};

List<String> get colombiaDepartments => colombiaRegions.keys.toList();

List<String> citiesOf(String? department) => colombiaRegions[department] ?? const [];
