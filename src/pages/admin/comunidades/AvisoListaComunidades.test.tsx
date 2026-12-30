import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AvisoListaComunidades from './AvisoListaComunidades';

afterEach(cleanup);

describe('AvisoListaComunidades', () => {
  it('explains the platform account calmly and points to where the organizations are', () => {
    render(<AvisoListaComunidades fallo="Entrá con un usuario de la administración para ver sus comunidades." onReintentar={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Estás con la cuenta de plataforma');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al panel de plataforma' })).toHaveAttribute('href', '/admin/tenants');
  });

  it('keeps the alert and the retry for a real failure', () => {
    const reintentar = vi.fn();
    render(<AvisoListaComunidades fallo="No hay conexión con el servidor." onReintentar={reintentar} />);
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos leer tus comunidades');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(reintentar).toHaveBeenCalledOnce();
  });
});
