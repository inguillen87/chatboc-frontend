import React from 'react';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {describe,expect,it,vi} from 'vitest';
import {InstitutionalHowItWorks,InstitutionalPlacesMap,InstitutionalTopicPicker} from './InstitutionalHomeSections';

const places=[
  {label:'Ushuaia',target:'contact-ushuaia',lat:-54.8019,lng:-68.303},
  {label:'Río Grande',target:'contact-rio-grande',lat:-53.7877,lng:-67.7095},
  {label:'Tolhuin',target:'contact-other',lat:-54.5108,lng:-67.1955},
];

describe('home sections of the published assistant',()=>{
  it('offers every place as a button; the picture adds nothing a screen reader needs',()=>{
    const onOpen=vi.fn();
    const {container}=render(<InstitutionalPlacesMap localities={places} value="Tolhuin" onOpen={onOpen}/>);
    const region=screen.getByRole('region',{name:'Oficinas por ciudad'});
    expect(within(region).getAllByRole('button').map(button=>button.textContent)).toEqual(
      ['Contactos de Ushuaia','Contactos de Río Grande','Contactos de Tolhuin']);
    expect(within(region).getByRole('button',{name:'Contactos de Tolhuin'})).toHaveAttribute('aria-current','true');
    expect(container.querySelector('svg.institutional-places__map')).toHaveAttribute('aria-hidden','true');
    expect(region).toHaveTextContent('El mapa muestra 3 ciudades.');
    // Every city can be reached: directions open the person's maps app, in another tab.
    const route=within(region).getByRole('link',{name:'Cómo llegar a Ushuaia (abre Google Maps en otra pestaña)'});
    expect(route).toHaveAttribute('href','https://www.google.com/maps/dir/?api=1&destination=-54.80190,-68.30300');
    expect(route).toHaveAttribute('rel','noopener noreferrer');
    // A click on a pin does what its button does, and pointing at one lights up the other.
    const pins=container.querySelectorAll('.institutional-places__pin');
    fireEvent.mouseEnter(pins[0]);
    expect(within(region).getByRole('button',{name:'Contactos de Ushuaia'}).closest('li')).toHaveAttribute('data-lit','true');
    fireEvent.click(pins[0]);
    expect(onOpen).toHaveBeenLastCalledWith(places[0],within(region).getByRole('button',{name:'Contactos de Ushuaia'}));
    fireEvent.click(within(region).getByRole('button',{name:'Contactos de Río Grande'}));
    expect(onOpen).toHaveBeenCalledWith(places[1],expect.any(HTMLElement));
  });

  it('keeps the buttons and drops the picture when places have no coordinates',()=>{
    const {container}=render(<InstitutionalPlacesMap value={null} onOpen={()=>undefined}
      localities={[{label:'Norte',target:'a'},{label:'Sur',target:'b'}]}/>);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(container.querySelector('svg.institutional-places__map')).toBeNull();
  });

  it('shows nothing for a single place',()=>{
    const {container}=render(<InstitutionalPlacesMap value={null} onOpen={()=>undefined} localities={[places[0]]}/>);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists how it works as three ordered steps',()=>{
    render(<InstitutionalHowItWorks/>);
    const region=screen.getByRole('region',{name:'Cómo funciona'});
    expect(within(region).getAllByRole('listitem')).toHaveLength(3);
    expect(region).toHaveTextContent('No hace falta registrarse ni dar datos personales.');
  });

  it('opens a topic only when «Ver tema» is pressed, never on choosing',()=>{
    const onOpen=vi.fn();
    render(<InstitutionalTopicPicker onOpen={onOpen} topics={[{id:'cud',label:'🪪 Certificados: CUD y CMO'},{id:'rupe',label:'💳 Pensión RUPE'}]}/>);
    const list=screen.getByRole('combobox',{name:'O elegí un tema'});
    expect(within(list).getAllByRole('option').map(option=>option.textContent)).toEqual(['Todos los temas','Certificados: CUD y CMO','Pensión RUPE']);
    expect(screen.getByRole('button',{name:'Ver tema'})).toBeDisabled();
    fireEvent.change(list,{target:{value:'rupe'}});
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Ver tema'}));
    expect(onOpen).toHaveBeenCalledWith('rupe',expect.any(HTMLElement));
  });
});
