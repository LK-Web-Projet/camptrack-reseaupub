import { describe, it, expect } from 'vitest';
import { detecterFormat, formatAccepte, FORMATS_IMAGE, FORMATS_IMAGE_WEB, FORMATS_DOCUMENT } from './uploadValidation';

const octets = (...parties: (number[] | string)[]) =>
  new Uint8Array(parties.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

const JPEG = octets([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const PNG = octets([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = octets('RIFF', [0, 0, 0, 0], 'WEBPVP8 ');
const HEIC = octets([0, 0, 0, 0x18], 'ftypheic', [0, 0, 0, 0]);
const PDF = octets('%PDF-1.7\n');
const DOCX = octets([0x50, 0x4b, 0x03, 0x04, 0x14, 0]);
const SVG = octets('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = octets('<!doctype html><script>alert(1)</script>');

describe('detecterFormat', () => {
  it('reconnaît les formats acceptés par leur contenu', () => {
    expect(detecterFormat(JPEG)).toBe('jpeg');
    expect(detecterFormat(PNG)).toBe('png');
    expect(detecterFormat(WEBP)).toBe('webp');
    expect(detecterFormat(HEIC)).toBe('heic');
    expect(detecterFormat(PDF)).toBe('pdf');
    expect(detecterFormat(DOCX)).toBe('office-ooxml');
  });

  it('ne reconnaît ni SVG ni HTML, quel que soit le type MIME annoncé', () => {
    expect(detecterFormat(SVG)).toBeNull();
    expect(detecterFormat(HTML)).toBeNull();
    expect(detecterFormat(new Uint8Array())).toBeNull();
  });
});

describe('formatAccepte', () => {
  it('filtre selon la liste demandée', () => {
    expect(formatAccepte(HEIC, FORMATS_IMAGE)).toBe('heic');
    expect(formatAccepte(HEIC, FORMATS_IMAGE_WEB)).toBeNull();
    expect(formatAccepte(PDF, FORMATS_IMAGE)).toBeNull();
    expect(formatAccepte(PDF, FORMATS_DOCUMENT)).toBe('pdf');
    expect(formatAccepte(SVG, [...FORMATS_IMAGE, ...FORMATS_DOCUMENT])).toBeNull();
  });
});
