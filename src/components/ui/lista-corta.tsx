import React, { createContext, useContext, useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';

/** On inside screens that show one thing at a time; outside them a list is shown whole, as always. */
const Cortas = createContext(false);
export const ListasCortas = Cortas.Provider;
export const useListasCortas = () => useContext(Cortas);

/**
 * The first few items of a long list and a button for the rest.
 * Returns what to draw and the button (null when everything is already in view).
 */
export function useListaCorta<T>(items: T[], cuantos: number, que: string): [T[], React.ReactNode] {
  const cortar = useContext(Cortas);
  const [todo, setTodo] = useState(false);
  if (!cortar || items.length <= cuantos) return [items, null];
  return [
    todo ? items : items.slice(0, cuantos),
    <Button key="ver" type="button" variant="outline" aria-expanded={todo} onClick={() => setTodo((v) => !v)} className="group mt-3 min-h-11 w-full">
      {todo ? 'Ver menos' : `Ver ${items.length - cuantos} ${que} más`}
      <ChevronDown aria-hidden="true" className={`ml-2 h-4 w-4 transition-transform ${todo ? 'rotate-180' : 'group-hover:translate-y-0.5'}`} />
    </Button>,
  ];
}
