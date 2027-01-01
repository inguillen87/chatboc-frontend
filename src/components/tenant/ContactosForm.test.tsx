import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ContactosForm } from './ContactosForm';

afterEach(cleanup);

describe('ContactosForm', () => {
  it('keeps what is typed and saves once, on «Guardar contacto»', () => {
    const onSave = vi.fn();
    render(<ContactosForm value={{ telefono: '', email: 'antes@ejemplo.test' }} saving={false} onSave={onSave} />);
    const telefono = screen.getByLabelText('Teléfono') as HTMLInputElement;
    const guardar = screen.getByRole('button', { name: 'Guardar contacto' }) as HTMLButtonElement;
    expect(guardar.disabled).toBe(true);
    for (const valor of ['0', '00', '000 0001 ']) fireEvent.change(telefono, { target: { value: valor } });
    expect(telefono.value).toBe('000 0001 ');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('Tenés cambios sin guardar.');
    fireEvent.click(guardar);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ telefono: '000 0001', whatsapp_humano: '', email: 'antes@ejemplo.test' });
  });

  it('does not save while another save is on its way, and can discard the draft', () => {
    const onSave = vi.fn();
    const { rerender } = render(<ContactosForm value={{ email: 'antes@ejemplo.test' }} saving onSave={onSave} />);
    const email = screen.getByLabelText('Email') as HTMLInputElement;
    fireEvent.change(email, { target: { value: 'nuevo@ejemplo.test' } });
    expect((screen.getByRole('button', { name: 'Guardando…' }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<ContactosForm value={{ email: 'antes@ejemplo.test' }} saving={false} onSave={onSave} />);
    expect(email.value).toBe('nuevo@ejemplo.test');
    fireEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }));
    expect(email.value).toBe('antes@ejemplo.test');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('shows what the server confirms once the save comes back', () => {
    const { rerender } = render(<ContactosForm value={{ telefono: '1' }} saving={false} onSave={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '12' } });
    rerender(<ContactosForm value={{ telefono: '12' }} saving={false} onSave={vi.fn()} />);
    expect((screen.getByLabelText('Teléfono') as HTMLInputElement).value).toBe('12');
    expect(screen.getByRole('status').textContent).toBe('');
  });
});
