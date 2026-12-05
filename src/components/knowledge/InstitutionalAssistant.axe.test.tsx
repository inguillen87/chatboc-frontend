import React from 'react';
import axe from 'axe-core';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {workspace,reply} from '../../../tests/fixtures/institutional-assistant.synthetic';
const transport=vi.hoisted(()=>({fetch:vi.fn()}));
vi.mock('@/utils/api',()=>({apiFetch:(...args:unknown[])=>transport.fetch(...args)}));
import InstitutionalAssistant from './InstitutionalAssistant';

// WCAG 2.x A/AA rules that can run in jsdom (color contrast needs real layout: checked in the browser lab).
const RULES={runOnly:{type:'tag' as const,values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},rules:{'color-contrast':{enabled:false}}};
const violations=async(root:Element)=>{
  const result=await axe.run(root,RULES);
  return result.violations.map(v=>`${v.id} (${v.impact}): ${v.nodes.map(n=>n.target.join(' ')).slice(0,3).join(' | ')}`);
};

beforeEach(()=>{transport.fetch.mockReset();});
afterEach(cleanup);

describe('public assistant passes automated WCAG 2.2 A/AA checks',()=>{
  it('initial menu, an answer and «Documentos y fuentes»',async()=>{
    const value=workspace({visibility:'public',can_edit:false});transport.fetch.mockResolvedValueOnce(value);
    const {container}=render(<main><h1>Portal</h1><InstitutionalAssistant tenantSlug={value.tenant.slug} mode="public"/></main>);
    await screen.findByTestId('institutional-assistant');
    expect(await violations(container)).toEqual([]);
    transport.fetch.mockResolvedValueOnce(reply('requirements',value));
    fireEvent.click(screen.getByRole('button',{name:value.knowledge!.initial.actions[0].label}));
    await screen.findByRole('button',{name:'Hacer otra consulta'});
    expect(await violations(container)).toEqual([]);
    fireEvent.click(screen.getAllByRole('button',{name:value.ui.sources})[0]);
    const dialog=await screen.findByRole('dialog');
    expect(await violations(dialog)).toEqual([]);
  });
});
