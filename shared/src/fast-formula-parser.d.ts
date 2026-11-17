/** Déclarations minimales de fast-formula-parser (MIT) — le paquet ne fournit pas de types. */
declare module "fast-formula-parser" {
  interface CellRef {
    sheet?: string;
    row: number; // 1-based
    col: number; // 1-based
  }
  interface RangeRef {
    sheet?: string;
    from: { row: number; col: number };
    to: { row: number; col: number };
  }
  interface Position {
    sheet: string;
    row: number;
    col: number;
  }
  interface ParserOptions {
    functions?: Record<string, (...args: any[]) => unknown>;
    onCell?: (ref: CellRef) => unknown;
    onRange?: (ref: RangeRef) => unknown[][];
    onVariable?: (name: string, sheet: string) => CellRef | RangeRef | null;
  }
  class FormulaError extends Error {
    constructor(error: string, msg?: string, details?: unknown);
    static readonly DIV0: FormulaError;
    static readonly NA: FormulaError;
    static readonly NAME: FormulaError;
    static readonly NULL: FormulaError;
    static readonly NUM: FormulaError;
    static readonly REF: FormulaError;
    static readonly VALUE: FormulaError;
  }
  class FormulaParser {
    constructor(options?: ParserOptions);
    parse(formula: string, position: Position, allowReturnArray?: boolean): unknown;
    static readonly FormulaError: typeof FormulaError;
    static readonly FormulaHelpers: {
      accept(param: unknown, type?: number | null, defValue?: unknown, flat?: boolean, allowSingleValue?: boolean): any;
      flattenParams(params: unknown[], valueType: number | null, allowUnion: boolean, hook: (item: unknown, info: unknown) => void, defValue?: unknown, minSize?: number): void;
    };
    static readonly Types: { NUMBER: number; ARRAY: number; BOOLEAN: number; STRING: number; COLLECTIONS: number };
    static readonly MAX_ROW: number;
    static readonly MAX_COLUMN: number;
  }
  export = FormulaParser;
}
