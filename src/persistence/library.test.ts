import { describe, expect, it } from 'vitest';
import { validateCustomBabbo } from '../engine';
import { blankBabbo, cleanLibrary, exportLibrary, newBabboId, parseImport, randomLook } from './library';

describe('libreria dei Babbi', () => {
  it('un Babbo nuovo è già valido', () => {
    for (let i = 0; i < 30; i++) {
      const b = blankBabbo([]);
      b.look = randomLook();
      expect(validateCustomBabbo(b)).toEqual([]);
    }
  });

  it('esporta e reimporta senza perdere nulla, cambiando gli id già usati', () => {
    const a = { ...blankBabbo([]), name: 'Zio Turbo' };
    const b = { ...blankBabbo([a.id]), name: 'Nonna Fulmine', text: 'Testo mio' };
    const text = exportLibrary([a, b]);
    const fresh = parseImport(text, []);
    expect(fresh.errors).toEqual([]);
    expect(fresh.babbi.map((x) => x.id)).toEqual([a.id, b.id]);
    expect(fresh.babbi[1].text).toBe('Testo mio');
    const again = parseImport(text, [a.id, b.id]);
    expect(again.babbi).toHaveLength(2);
    expect(again.babbi[0].id).not.toBe(a.id);
    expect(again.babbi[0].id).toMatch(/^mio-zio-turbo-/);
    expect(again.babbi[0].name).toBe('Zio Turbo');
  });

  it('accetta un Babbo singolo, accorcia i testi e corregge le regole', () => {
    const one = { ...blankBabbo([]), name: 'X'.repeat(80), rating: 42 };
    one.rules = [{ when: 'afterRoll', cond: 'always', who: 'allOthers', effect: 'move', amount: 9, limit: 'always' }];
    const res = parseImport(JSON.stringify(one), []);
    expect(res.errors).toEqual([]);
    expect(res.babbi[0].name.length).toBeLessThanOrEqual(28);
    expect(res.babbi[0].rating).toBe(10);
    expect(res.babbi[0].rules[0].effect).toBe('reroll');
  });

  it('rifiuta testo non valido o Babbi rotti', () => {
    expect(parseImport('ciao', []).errors[0]).toContain('JSON');
    expect(parseImport('[]', []).errors[0]).toContain('non ci sono');
    const broken = parseImport(JSON.stringify([{ name: 'Senza faccia' }]), []);
    expect(broken.babbi).toEqual([]);
    expect(broken.errors.join(' ')).toContain('Senza faccia');
  });

  it('cleanLibrary scarta Babbi invalidi e doppioni', () => {
    const a = blankBabbo([]);
    expect(cleanLibrary([a, a, { nome: 'strano' }, null])).toEqual([a]);
    expect(cleanLibrary('niente')).toEqual([]);
  });

  it('gli id nuovi non collidono con quelli presi né con i Babbi del gioco', () => {
    const taken = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const id = newBabboId('Babbo Natale', taken);
      expect(taken.has(id)).toBe(false);
      expect(id).toMatch(/^mio-babbo-natale-[a-z0-9]+$/);
      taken.add(id);
    }
  });
});
