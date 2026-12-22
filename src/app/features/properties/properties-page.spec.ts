import { describe, expect, it } from 'vitest';
import { filterHouses } from './properties-page';

const houses = [
  { address: '512 S 3rd St', is_active: true, isOccupied: false },
  { address: '913 Yukon Ave', is_active: true, isOccupied: true },
  { address: '1002 Elm', is_active: false, isOccupied: false },
];

describe('filterHouses', () => {
  it('hides past houses from All, Rented, and Vacant', () => {
    expect(filterHouses(houses, 'all').map((h) => h.address)).toEqual([
      '512 S 3rd St',
      '913 Yukon Ave',
    ]);
    expect(filterHouses(houses, 'vacant').map((h) => h.address)).toEqual(['512 S 3rd St']);
    expect(filterHouses(houses, 'occupied').map((h) => h.address)).toEqual(['913 Yukon Ave']);
  });

  it('shows past houses only under the Past houses filter', () => {
    expect(filterHouses(houses, 'past').map((h) => h.address)).toEqual(['1002 Elm']);
  });
});
