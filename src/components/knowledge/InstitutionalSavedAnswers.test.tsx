import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it} from 'vitest';
import InstitutionalSavedAnswers,{SaveAnswerButton,readSavedAnswers,removeSavedAnswer,saveAnswer} from './InstitutionalSavedAnswers';

const labels={saved_save:'Guardar para leer sin conexión',saved_saved:'Guardada en este dispositivo',saved_title:'Respuestas guardadas en este dispositivo',
  saved_note:'Guardada el {date}.',saved_stale:'Puede haber cambiado: cuando tengas conexión, abrila de nuevo.',saved_remove:'Quitar de este dispositivo',
  saved_offline:'No hay conexión. Estas son las respuestas que guardaste en este dispositivo.'};
const answer={id:'requisitos',title:'Requisitos',text:'Llevá:\n• DNI.\n• Certificado.',revision:'a'.repeat(64)};

describe('answers kept on the device',()=>{
  beforeEach(()=>window.localStorage.clear());
  afterEach(cleanup);

  it('keeps an answer with one press and lets go of it with another',()=>{
    render(<SaveAnswerButton tenant="demo" answer={answer} labels={labels}/>);
    const button=screen.getByRole('button',{name:'Guardar para leer sin conexión'});
    expect(button).toHaveAttribute('aria-pressed','false');
    fireEvent.click(button);
    expect(screen.getByRole('button',{name:'Guardada en este dispositivo'})).toHaveAttribute('aria-pressed','true');
    expect(readSavedAnswers('demo')).toMatchObject([{id:'requisitos',title:'Requisitos',revision:'a'.repeat(16)}]);
    expect(readSavedAnswers('otra')).toEqual([]);
    fireEvent.click(screen.getByRole('button',{name:'Guardada en este dispositivo'}));
    expect(readSavedAnswers('demo')).toEqual([]);
    expect(window.localStorage.getItem('chatboc.guardadas.demo')).toBeNull();
  });

  it('lists what was kept, says when, and warns when the published answer may have changed',()=>{
    expect(render(<InstitutionalSavedAnswers tenant="demo" labels={labels}/>).container).toBeEmptyDOMElement();
    cleanup();
    saveAnswer('demo',answer,Date.UTC(2026,11,29,15));
    saveAnswer('demo',{...answer,id:'turnos',title:'Turnos',text:'Se piden por teléfono.'},Date.UTC(2026,11,30,15));
    render(<InstitutionalSavedAnswers tenant="demo" labels={labels} currentRevision={'a'.repeat(64)}/>);
    expect(screen.getByText('Respuestas guardadas en este dispositivo (2)')).toBeInTheDocument();
    expect(screen.getAllByText(/Guardada el \d+ de diciembre\./)).toHaveLength(2);
    expect(screen.queryByText(/Puede haber cambiado/)).not.toBeInTheDocument();
    expect(screen.getByText('DNI.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button',{name:'Quitar de este dispositivo'})[0]);
    expect(readSavedAnswers('demo').map(item=>item.id)).toEqual(['requisitos']);
    cleanup();
    render(<InstitutionalSavedAnswers tenant="demo" labels={labels} currentRevision={'b'.repeat(64)}/>);
    expect(screen.getByText(/Puede haber cambiado/)).toBeInTheDocument();
  });

  it('is all there is to read when the assistant cannot be loaded',()=>{
    saveAnswer('demo',answer);
    render(<InstitutionalSavedAnswers tenant="demo" labels={labels} offline/>);
    expect(screen.getByRole('heading',{name:'Respuestas guardadas en este dispositivo (1)'})).toBeInTheDocument();
    expect(screen.getByText(/No hay conexión\./)).toBeInTheDocument();
    expect(screen.getByText(/Puede haber cambiado/)).toBeInTheDocument();
  });

  it('keeps twelve at most, newest first, and survives broken storage',()=>{
    for(let i=0;i<15;i+=1)saveAnswer('demo',{...answer,id:`n${i}`},i);
    expect(readSavedAnswers('demo')).toHaveLength(12);
    expect(readSavedAnswers('demo')[0].id).toBe('n14');
    saveAnswer('demo',{...answer,id:'n5',text:'Nuevo texto.'},99);
    expect(readSavedAnswers('demo')[0]).toMatchObject({id:'n5',text:'Nuevo texto.'});
    window.localStorage.setItem('chatboc.guardadas.demo','{');
    expect(readSavedAnswers('demo')).toEqual([]);
    window.localStorage.setItem('chatboc.guardadas.demo',JSON.stringify([{id:'x'},answer,{...answer,saved_at:1,text:'x'.repeat(12001)}]));
    expect(readSavedAnswers('demo')).toEqual([]);
    expect(removeSavedAnswer('demo','nada')).toBe(true);
  });
});
