// Web variant: bundled samples are plain URLs of the static export; the DOCX (carried as base64) and the
// HTML print version (a string) become blob: URLs, the DOCX once per page and a print version once per name.
import { Asset } from 'expo-asset';

import type { CacheableFile } from './file-cache';
import { MOCK_DOCX_BASE64 } from './generated/mock-docx';
import { mockPrintHtml } from './mock-print-html';
import { MOCK_SAMPLE_MODULES } from './mock-sample-assets';
import { MOCK_SAMPLE_MIME, type MockSampleKey } from './mock-samples';

let docxUrl: string | null = null;
const printHtmlUrls = new Map<string, string>();

function printHtmlBlobUrl(fileName: string): string {
  let url = printHtmlUrls.get(fileName);
  if (url === undefined) {
    url = URL.createObjectURL(new Blob([mockPrintHtml(fileName)], { type: `${MOCK_SAMPLE_MIME.printHtml};charset=utf-8` }));
    printHtmlUrls.set(fileName, url);
  }
  return url;
}

function docxBlobUrl(): string {
  if (docxUrl === null) {
    const binary = atob(MOCK_DOCX_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    docxUrl = URL.createObjectURL(new Blob([bytes], { type: MOCK_SAMPLE_MIME.docx }));
  }
  return docxUrl;
}

export function mockSampleUri(key: MockSampleKey): string {
  if (key === 'docx' || key === 'printHtml') return '';
  return Asset.fromModule(MOCK_SAMPLE_MODULES[key]).uri;
}

export async function materialiseMockSample(key: MockSampleKey, file: CacheableFile): Promise<string> {
  if (key === 'docx') return docxBlobUrl();
  if (key === 'printHtml') return printHtmlBlobUrl(file.originalName);
  return mockSampleUri(key);
}
