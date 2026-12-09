import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error The existing test harness uses jsdom without declaration files.
import { JSDOM } from 'jsdom';
import React from 'react';
const dom = new JSDOM('<html><body></body></html>');
for (const key of ['window','document','HTMLElement','HTMLInputElement','Event']) Object.defineProperty(globalThis,key,{value:(dom.window as any)[key],configurable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
const {render,fireEvent,cleanup}=await import('@testing-library/react');
const {useAppliedFilters,FilterActions}=await import('../components/applied-filters');
test('draft filters wait for Apply or Enter; invalid dates retain results and Reset restores defaults',()=>{
  function Fixture(){
    const f=useAppliedFilters({query:'',from:'',to:''});
    const [query,setQuery]=f.field('query');
    const [,setFrom]=f.field('from'),[,setTo]=f.field('to');
    return <div onKeyDown={f.onKeyDown}><input aria-label="Search" value={f.draft.query} onChange={e=>setQuery(e.target.value)}/><input aria-label="From" value={f.draft.from} onChange={e=>setFrom(e.target.value)}/><input aria-label="To" value={f.draft.to} onChange={e=>setTo(e.target.value)}/><output data-testid="result">{query||'Default'}</output><FilterActions filters={f}/></div>;
  }
  const ui=render(<Fixture/>);
  fireEvent.change(ui.getByLabelText('Search'),{target:{value:'Nails'}});
  assert.equal(ui.getByTestId('result').textContent,'Default');
  fireEvent.click(ui.getByText('Apply filters'));
  assert.equal(ui.getByTestId('result').textContent,'Nails');
  fireEvent.change(ui.getByLabelText('Search'),{target:{value:'Hair'}});
  ui.rerender(<Fixture/>);
  assert.equal(ui.getByTestId('result').textContent,'Nails');
  fireEvent.keyDown(ui.getByLabelText('Search'),{key:'Enter'});
  assert.equal(ui.getByTestId('result').textContent,'Hair');
  fireEvent.change(ui.getByLabelText('From'),{target:{value:'2026-12-09'}});
  fireEvent.change(ui.getByLabelText('To'),{target:{value:'2026-12-01'}});
  fireEvent.click(ui.getByText('Apply filters'));
  assert.ok(ui.getByRole('alert'));
  assert.equal(ui.getByTestId('result').textContent,'Hair');
  fireEvent.click(ui.getByText('Reset filters'));
  assert.equal(ui.getByTestId('result').textContent,'Default');
  assert.equal((ui.getByLabelText('Search') as HTMLInputElement).value,'');
  cleanup();
});
