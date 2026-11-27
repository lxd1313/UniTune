import type { UniTuneApi } from '@shared/types';

declare global {
  interface Window {
    unitune: UniTuneApi;
  }
}

declare module 'react' {
  interface DialogHTMLAttributes<T> extends HTMLAttributes<T> {
    closedby?: 'any' | 'closerequest' | 'none';
  }
}
