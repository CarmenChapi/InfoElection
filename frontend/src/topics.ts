import { BriefcaseBusiness, Globe, GraduationCap, HeartPulse, House, Leaf, ReceiptText, Wallet } from 'lucide-react';

export const suggestedTopics = [
  { name: 'Vivienda', query: 'Alquiler de vivienda', icon: House },
  { name: 'Sanidad', query: 'Listas de espera', icon: HeartPulse },
  { name: 'Empleo', query: 'Contratación', icon: BriefcaseBusiness },
  { name: 'Educación', query: 'Formación profesional', icon: GraduationCap },
  { name: 'Pensiones', query: 'Jubilación anticipada', icon: Wallet },
  { name: 'Impuestos', query: 'IRPF', icon: ReceiptText },
  { name: 'Inmigración', query: 'Política migratoria', icon: Globe },
  { name: 'Medio ambiente', query: 'Energías renovables', icon: Leaf },
];

export const carouselTopicNames = [
  'Vivienda', 'Sanidad', 'Educación', 'Empleo',
  'Pensiones', 'Fiscalidad', 'Economía', 'Empresas y autónomos',
  'Industria', 'Energía', 'Medio ambiente', 'Agricultura y pesca',
  'Mundo rural', 'Transporte', 'Inmigración', 'Seguridad',
  'Justicia', 'Familia e infancia', 'Juventud', 'Políticas sociales',
  'Igualdad y derechos', 'Administración', 'Democracia', 'Organización territorial',
  'Tecnología y ciencia', 'Cultura y deporte', 'Turismo', 'Defensa y política exterior',
];
