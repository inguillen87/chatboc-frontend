import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import MenuBuilder from './MenuBuilder';
import type { MenuConfig } from '@/types/TenantConfig';

afterEach(cleanup);

const menu = (): MenuConfig => ({
  version: 1,
  main_menu: [
    { id: 'reclamos', label: 'Reclamos', type: 'submenu' },
    { id: 'web', label: 'Sitio web', type: 'link', url: 'https://ejemplo.test' },
  ],
  submenus: { reclamos: [{ id: 'luz', label: 'Alumbrado', type: 'ticket_category', ticket_category: 'alumbrado' }] },
});

describe('MenuBuilder', () => {
  it('names every action, in Spanish, and keeps them visible without hover', () => {
    render(<MenuBuilder value={menu()} onChange={vi.fn()} />);
    const editar = screen.getByRole('button', { name: 'Editar la opción Sitio web' });
    const borrar = screen.getByRole('button', { name: 'Borrar la opción Sitio web' });
    for (const boton of [editar, borrar]) expect(boton.closest('[class*="opacity-0"]')).toBeNull();
    expect(screen.getByText('Enlace')).toBeTruthy();
    expect(screen.getByText('Submenú')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Agregar opción/ })).toBeTruthy();
  });

  it('asks before deleting, and "No" leaves the menu as it was', () => {
    const onChange = vi.fn();
    render(<MenuBuilder value={menu()} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la opción Sitio web' }));
    expect(onChange).not.toHaveBeenCalled();
    const pregunta = screen.getByRole('group', { name: 'Borrar la opción Sitio web' });
    fireEvent.click(within(pregunta).getByRole('button', { name: 'No' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la opción Sitio web' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].main_menu.map((i: { id: string }) => i.id)).toEqual(['reclamos']);
  });

  it('does not save a new option until it has a name, and cancelling leaves nothing behind', () => {
    const onChange = vi.fn();
    render(<MenuBuilder value={menu()} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Agregar opción/ }));
    expect(onChange).not.toHaveBeenCalled();
    const formulario = screen.getByRole('form', { name: 'Nueva opción del menú' });
    expect((within(formulario).getByRole('button', { name: 'Agregar opción' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(formulario).getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Agregar opción/ }));
    const otro = screen.getByRole('form', { name: 'Nueva opción del menú' });
    fireEvent.change(within(otro).getByLabelText('Nombre de la opción'), { target: { value: '  Turnos  ' } });
    fireEvent.change(within(otro).getByLabelText('Dirección del enlace'), { target: { value: 'https://ejemplo.test/turnos' } });
    fireEvent.submit(otro);
    expect(onChange).toHaveBeenCalledTimes(1);
    const guardado = onChange.mock.calls[0][0].main_menu;
    expect(guardado).toHaveLength(3);
    expect(guardado[2]).toMatchObject({ label: 'Turnos', type: 'link', url: 'https://ejemplo.test/turnos' });
  });

  it('edits an option with every field tied to its label, and opens a submenu', () => {
    const onChange = vi.fn();
    render(<MenuBuilder value={menu()} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar la opción Sitio web' }));
    const formulario = screen.getByRole('form', { name: 'Editar la opción Sitio web' });
    for (const etiqueta of ['Nombre de la opción', 'Identificador', 'Descripción (opcional)', 'Dirección del enlace']) {
      expect(within(formulario).getByLabelText(etiqueta)).toBeTruthy();
    }
    fireEvent.change(within(formulario).getByLabelText('Nombre de la opción'), { target: { value: 'Portal' } });
    fireEvent.submit(formulario);
    expect(onChange.mock.calls[0][0].main_menu[1]).toMatchObject({ id: 'web', label: 'Portal' });

    fireEvent.click(screen.getByRole('button', { name: /Ver opciones/ }));
    expect(screen.getByText('Alumbrado')).toBeTruthy();
    expect(screen.getByText('Categoría de reclamo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Menú principal' }));
    expect(screen.getByText('Sitio web')).toBeTruthy();
  });
});
