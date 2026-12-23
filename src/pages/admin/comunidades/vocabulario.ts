import { createContext, useContext } from 'react';

/** The panel's words for each kind of community: units in a building, lots in a gated community, members in a club. */
export interface Vocabulario {
  unidad: string; Unidad: string; unidades: string; Unidades: string; lugar: string; vecinos: string;
  expensa: string; Expensa: string; expensas: string; Expensas: string;
}

const EDIFICIO: Vocabulario = {
  unidad: 'unidad', Unidad: 'Unidad', unidades: 'unidades', Unidades: 'Unidades', lugar: 'el edificio', vecinos: 'vecinos',
  expensa: 'expensa', Expensa: 'Expensa', expensas: 'expensas', Expensas: 'Expensas',
};

export const VOCABULARIOS: Record<string, Vocabulario> = {
  consorcio: EDIFICIO,
  barrio_cerrado: { ...EDIFICIO, unidad: 'lote', Unidad: 'Lote', unidades: 'lotes', Unidades: 'Lotes', lugar: 'el barrio' },
  complejo: { ...EDIFICIO, unidad: 'dúplex', Unidad: 'Dúplex', unidades: 'dúplex', Unidades: 'Dúplex', lugar: 'el complejo' },
  club: {
    unidad: 'socio', Unidad: 'Socio', unidades: 'socios', Unidades: 'Socios', lugar: 'el club', vecinos: 'titulares',
    expensa: 'cuota', Expensa: 'Cuota', expensas: 'cuotas', Expensas: 'Cuotas',
  },
};

export const vocabularioDe = (tipo?: string | null): Vocabulario => VOCABULARIOS[tipo ?? ''] ?? EDIFICIO;
export const VocabularioContext = createContext<Vocabulario>(EDIFICIO);
export const useVocabulario = () => useContext(VocabularioContext);
