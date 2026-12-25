import { TestBed } from '@angular/core/testing';
import { describe, it, expect, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { ExpenseService } from './expense.service';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';

/** Chainable Supabase query-builder stub that records insert/update payloads. */
function makeSupabase(result: { data: unknown; error: unknown }) {
  const calls: { insert?: unknown; update?: unknown; eq: unknown[][]; in: unknown[][] } = {
    eq: [],
    in: [],
  };
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'order', 'gte', 'lte', 'limit']) {
    builder[method] = vi.fn(() => builder);
  }
  builder['eq'] = vi.fn((...args: unknown[]) => {
    calls.eq.push(args);
    return builder;
  });
  builder['in'] = vi.fn((...args: unknown[]) => {
    calls.in.push(args);
    return builder;
  });
  builder['insert'] = vi.fn((payload: unknown) => {
    calls.insert = payload;
    return builder;
  });
  builder['update'] = vi.fn((payload: unknown) => {
    calls.update = payload;
    return builder;
  });
  builder['single'] = vi.fn(() => Promise.resolve(result));
  builder['then'] = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return { client: { from: vi.fn(() => builder) }, calls };
}

describe('ExpenseService (honor system)', () => {
  it('creates expenses as approved — no approval queue', async () => {
    const row = { id: 'exp-1', status: 'approved' };
    const { client, calls } = makeSupabase({ data: row, error: null });
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: client }],
    });
    const service = TestBed.inject(ExpenseService);

    const created = await firstValueFrom(
      service.createExpense({
        date: '2026-12-20',
        amount: 45,
        title: 'Amtrak Fort Worth to Oklahoma City',
        description: 'Amtrak ticket, reservation A72F28',
        irs_category_id: 2,
        subcategory_id: 'sub-1',
      }),
    );

    expect(calls.insert).toMatchObject({
      title: 'Amtrak Fort Worth to Oklahoma City',
      description: 'Amtrak ticket, reservation A72F28',
      status: 'approved',
    });
    expect(created).toEqual(row);
  });

  it('propagates insert errors', async () => {
    const { client } = makeSupabase({ data: null, error: new Error('insert failed') });
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: client }],
    });
    const service = TestBed.inject(ExpenseService);

    await expect(
      firstValueFrom(
        service.createExpense({
          date: '2026-12-20',
          amount: 1,
          title: 'x',
          description: 'x',
          irs_category_id: 2,
          subcategory_id: 'sub-1',
        }),
      ),
    ).rejects.toThrow('insert failed');
  });

  it('markReimbursed stamps date and manual method for a batch of ids', async () => {
    const { client, calls } = makeSupabase({ data: null, error: null });
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: client }],
    });
    const service = TestBed.inject(ExpenseService);

    await firstValueFrom(service.markReimbursed(['exp-9', 'exp-10']));

    expect(calls.update).toMatchObject({ reimbursed_via: 'manual' });
    expect((calls.update as { reimbursed_at: string }).reimbursed_at).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect(calls.in).toContainEqual(['id', ['exp-9', 'exp-10']]);
  });
});
