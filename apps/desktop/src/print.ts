import { hwpToMm, roundMm } from '@kword/doc-model';
import type { AppStore } from './state/store';

const PRINT_STYLE_ID = 'kw-print-page';

/**
 * Print the active document with the system print dialog, which also offers saving as PDF
 * (Windows: "Microsoft Print to PDF"). Pages are laid out at 100% for printing, then the zoom
 * is restored.
 */
export const printDocument = (store: AppStore): void => {
  const { history, zoom } = store.getState();
  const page = history.present.doc.sections[0]?.page;
  if (!page) return;
  const [w, h] = page.landscape ? [page.height, page.width] : [page.width, page.height];
  let style = document.getElementById(PRINT_STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = PRINT_STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = `@page { size: ${roundMm(hwpToMm(w))}mm ${roundMm(hwpToMm(h))}mm; margin: 0; }`;
  store.setState({ zoom: 1, printing: true });
  const restore = () => {
    store.setState({ zoom, printing: false });
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  // Let React re-render and re-paginate at 100% before the dialog opens.
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.print()));
};
