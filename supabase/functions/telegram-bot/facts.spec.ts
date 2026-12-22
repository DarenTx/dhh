import { describe, expect, it } from 'vitest';
import { MAX_FACTS_PER_MESSAGE, parseClassifiedFacts, stripPastHouseLabel } from './facts';

describe('parseClassifiedFacts', () => {
  it('returns every fact from a multi-house message', () => {
    const facts = parseClassifiedFacts({
      facts: [
        { kind: 'note', property_address: '524 S 3rd St', confidence: 0.95 },
        { kind: 'note', property_address: '1002 Elm', confidence: 0.95 },
        { kind: 'llc_note', property_address: null, confidence: 0.9 },
      ],
    });
    expect(facts).toHaveLength(3);
    expect(facts[1].property_address).toBe('1002 Elm');
  });

  it('tolerates the old single-fact shape', () => {
    expect(parseClassifiedFacts({ kind: 'note', confidence: 0.9 })).toHaveLength(1);
  });

  it('caps facts per message and drops junk entries', () => {
    const many = Array.from({ length: 10 }, () => ({ kind: 'note' }));
    expect(parseClassifiedFacts({ facts: [...many, null, 'x'] })).toHaveLength(
      MAX_FACTS_PER_MESSAGE,
    );
    expect(parseClassifiedFacts(null)).toEqual([]);
    expect(parseClassifiedFacts({})).toEqual([]);
  });
});

describe('stripPastHouseLabel', () => {
  it('removes the past-house label for exact address matching', () => {
    expect(stripPastHouseLabel('1002 Elm (past house, sold/inactive)')).toBe('1002 Elm');
    expect(stripPastHouseLabel('512 S 3rd St')).toBe('512 S 3rd St');
  });
});
