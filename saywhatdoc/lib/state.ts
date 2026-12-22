import type { Analysis, ErrorCode, LetterInput } from './schema';

export type AppState =
  | { view: 'home' }
  | { view: 'pages'; files: File[]; notice?: string }
  | { view: 'paste'; text: string }
  | { view: 'reading'; input: LetterInput }
  | { view: 'result'; result: Analysis; input?: LetterInput }
  | { view: 'error'; code: ErrorCode; input?: LetterInput };

export type AppAction =
  | { type: 'home' }
  | { type: 'pages'; files: File[]; notice?: string }
  | { type: 'paste'; text: string }
  | { type: 'read'; input: LetterInput }
  | { type: 'done'; result: Analysis; input?: LetterInput }
  | { type: 'fail'; code: ErrorCode; input?: LetterInput };

export function reducer(_state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'home':
      return { view: 'home' };
    case 'pages':
      return action.files.length
        ? { view: 'pages', files: action.files, notice: action.notice }
        : { view: 'home' };
    case 'paste':
      return { view: 'paste', text: action.text };
    case 'read':
      return { view: 'reading', input: action.input };
    case 'done':
      return { view: 'result', result: action.result, input: action.input };
    case 'fail':
      return { view: 'error', code: action.code, input: action.input };
  }
}
