import { describe, expect, it } from 'vitest';
import { voiceCommand } from './voiceCommands';

const choices = [
  { code: '1', label: '🪪 Certificados: CUD y CMO', target: 'cud' },
  { code: '2', label: '💳 Pensión RUPE', target: 'rupe' },
  { code: '7', label: '🥫 Módulo Alimentario', target: 'modulo' },
  { code: '0', label: '🤝 Contactos por ciudad', target: 'contactos' },
];

describe('spoken commands', () => {
  it('picks an option by its number, said in words or digits', () => {
    expect(voiceCommand('Opción tres', choices)).toBeNull(); // no option 3 here
    expect(voiceCommand('opción siete', choices)).toEqual({ kind: 'choice', target: 'modulo' });
    expect(voiceCommand('la 2', choices)).toEqual({ kind: 'choice', target: 'rupe' });
    expect(voiceCommand('Número uno.', choices)).toEqual({ kind: 'choice', target: 'cud' });
  });

  it('picks an option by its name', () => {
    expect(voiceCommand('Módulo alimentario', choices)).toEqual({ kind: 'choice', target: 'modulo' });
    expect(voiceCommand('pensión', choices)).toEqual({ kind: 'choice', target: 'rupe' });
  });

  it('understands navigation and reading', () => {
    expect(voiceCommand('Otra consulta', choices)).toEqual({ kind: 'ask-again' });
    expect(voiceCommand('volver al inicio', choices)).toEqual({ kind: 'home' });
    expect(voiceCommand('Leer la respuesta', choices)).toEqual({ kind: 'read' });
  });

  it('never takes a question for a command', () => {
    expect(voiceCommand('¿Cómo saco el CUD para mi hijo?', choices)).toBeNull();
    expect(voiceCommand('qué documentos necesito para la pensión no contributiva', choices)).toBeNull();
    expect(voiceCommand('', choices)).toBeNull();
  });
});
