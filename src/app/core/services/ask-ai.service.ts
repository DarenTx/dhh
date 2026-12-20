import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { extractFunctionErrorMessage } from './function-error';

export interface AskChart {
  type: 'bar' | 'line';
  title: string;
  labels: string[];
  series: { name: string; values: number[] }[];
}

export interface AskDocument {
  title: string;
  property: string | null;
  storage_path: string;
  created_at: string;
}

export interface AskResult {
  answer: string;
  charts: AskChart[];
  documents: AskDocument[];
}

export interface AskMessage {
  role: 'user' | 'assistant';
  text: string;
}

@Injectable({ providedIn: 'root' })
export class AskAiService {
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

  ask(messages: AskMessage[]): Observable<AskResult> {
    return from(
      this.supabase.functions
        .invoke('ask-ai', {
          body: {
            messages,
            question: messages[messages.length - 1]?.text ?? '',
            history: messages.slice(0, -1),
          },
        })
        .then(async ({ data, error }) => {
          if (error) throw new Error(await extractFunctionErrorMessage(error));
          if (data?.error) throw new Error(data.error);
          return {
            answer: data.answer as string,
            charts: (data.charts ?? []) as AskChart[],
            documents: (data.documents ?? []) as AskDocument[],
          };
        }),
    );
  }
}
