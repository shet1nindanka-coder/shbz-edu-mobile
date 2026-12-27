// The legal texts of the platform (100 §8.2), whole and word for word:
//   <LegalDocumentView document onOpenDocument />   the text of one document: the screen `legal.document`
//   <LegalDocumentSheet slug onClose />             the same in a window over another window
//   <LegalLinks />                                  © and the links to the documents: the sign-in, the rules of the platform
//   <LegalText />                                   one paragraph with links
export { LegalDocumentSheet, type LegalDocumentSheetProps } from './legal-document-sheet';
export { LegalDocumentView, type LegalDocumentViewProps } from './legal-document-view';
export { LegalLinks } from './legal-links';
export { LegalText, type LegalTextProps } from './legal-text';
