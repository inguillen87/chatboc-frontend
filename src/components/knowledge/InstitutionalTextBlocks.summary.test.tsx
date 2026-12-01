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
});
