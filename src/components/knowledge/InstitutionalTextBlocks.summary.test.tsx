import {fireEvent,render,screen} from '@testing-library/react';
import {describe,expect,it} from 'vitest';
import {InstitutionalTextBlocks} from './InstitutionalTextBlocks';

const long=['Resumen: el trámite es gratuito y se hace en tu ciudad.',
  'Requisitos:\n- DNI\n- Certificado médico',
  'Dónde: en la oficina de atención, de lunes a viernes de 9 a 13. '.repeat(6)].join('\n\n');

describe('summary first',()=>{
  it('shows the first block and reveals the rest in place',()=>{
    render(<InstitutionalTextBlocks text={long} summary/>);
    expect(screen.getByText(/Resumen: el trámite/)).toBeVisible();
    const more=screen.getByRole('button',{name:'Ver más'});
    expect(more).toHaveAttribute('aria-expanded','false');
    expect(screen.getByText('DNI')).not.toBeVisible();
    fireEvent.click(more);
    expect(screen.getByText('DNI')).toBeVisible();
    expect(screen.getByRole('button',{name:'Ver menos'})).toHaveAttribute('aria-expanded','true');
  });
  it('keeps short answers whole',()=>{
    render(<InstitutionalTextBlocks text={'Uno.\n\nDos.'} summary/>);
    expect(screen.queryByRole('button',{name:'Ver más'})).toBeNull();
  });
  const oficina='Dónde: en la oficina de atención, de lunes a viernes de 9 a 13. '.repeat(6);
  it('never stops at «prepará lo siguiente:» without the list it announces',()=>{
    render(<InstitutionalTextBlocks text={['Para el trámite, prepará:','- Nota firmada\n- Fotocopia de DNI',oficina].join('\n\n')} summary/>);
    expect(screen.getByText('Nota firmada')).toBeVisible();
    expect(screen.getByText('Fotocopia de DNI')).toBeVisible();
    expect(screen.getByText(/Dónde: en la oficina/)).not.toBeVisible();
    expect(screen.getByRole('button',{name:'Ver más'})).toBeInTheDocument();
  });
  it('does not ask for a tap to reveal a sentence or two',()=>{
    render(<InstitutionalTextBlocks text={['Para el trámite, prepará:','- '+'Recibos de sueldo de convivientes. '.repeat(12),'No envíes documentos por este chat.'].join('\n\n')} summary/>);
    expect(screen.queryByRole('button',{name:'Ver más'})).toBeNull();
    expect(screen.getByText(/No envíes documentos/)).toBeVisible();
  });
});
