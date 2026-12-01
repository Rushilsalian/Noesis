import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterTypes } from './gen-db-types.mjs';

const sample = `export type Json = string

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      noesis_a: {
        Row: {
          id: string
        }
        Relationships: []
      }
      other_secret: {
        Row: {
          id: string
        }
        Relationships: []
      }
    }
    Views: {
      other_view: {
        Row: {
          x: number | null
        }
      }
    }
    Functions: {
      noesis_fn: {
        Args: { p: string }
        Returns: boolean
      }
      other_fn: {
        Args: never
        Returns: boolean
      }
    }
    Enums: {
      noesis_e: "a" | "b"
      other_e: "c" | "d"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Tables<T> = T

export const Constants = {
  public: {
    Enums: {
      noesis_e: ["a", "b"],
      other_e: ["c", "d"],
    },
  },
} as const
`;

test('keeps only noesis_ entries and helper types', () => {
  const { text, included } = filterTypes(sample);
  assert.doesNotMatch(text, /other_/);
  assert.match(text, /noesis_a/);
  assert.match(text, /noesis_fn/);
  assert.match(text, /noesis_e: "a" \| "b"/);
  assert.match(text, /noesis_e: \["a", "b"\]/);
  assert.match(text, /export type Tables<T> = T/);
  assert.deepEqual(included.Tables, ['noesis_a']);
  assert.deepEqual(included.Views, []);
  assert.match(text, /Views: \{\n {6}\[_ in never\]: never\n {4}\}/);
});

test('fails loudly on unrecognised format', () => {
  assert.throws(() => filterTypes('export type X = 1\n'), /Database/);
  assert.throws(() => filterTypes(sample.replace('    Views: {', '    Vyews: {')), /missing section/);
});
