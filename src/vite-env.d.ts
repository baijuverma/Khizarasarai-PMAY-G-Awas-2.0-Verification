/// <reference types="vite/client" />
/// <reference types="vite-plugin-pages/client-solid" />

declare module "html2pdf.js" {
  interface Html2PdfChain {
    set(options: Record<string, unknown>): Html2PdfChain;
    from(element: HTMLElement | string): Html2PdfChain;
    save(): Promise<void>;
  }
  export default function html2pdf(): Html2PdfChain;
}
