import { describe, it, expect } from 'vitest';
import { sanitizeDocumentHtml } from './sanitizeDocumentHtml';

describe('sanitizeDocumentHtml', () => {
  it('conserve la mise en forme produite par mammoth', () => {
    const html = '<h1>Titre</h1><p><strong>Gras</strong> et <em>italique</em></p><table><tr><td colspan="2">A</td></tr></table>';
    expect(sanitizeDocumentHtml(html)).toBe(html);
  });

  it('supprime les scripts et les gestionnaires d\'événements', () => {
    const sortie = sanitizeDocumentHtml('<p onclick="alert(1)">x</p><script>alert(2)</script><img src="x" onerror="alert(3)">');
    expect(sortie).not.toMatch(/script|onclick|onerror|alert/);
  });

  it('neutralise les liens javascript:', () => {
    const sortie = sanitizeDocumentHtml('<a href="javascript:alert(1)">clic</a>');
    expect(sortie).not.toContain('javascript:');
    expect(sortie).toContain('clic');
  });

  it('garde les liens http et les ancres internes, ouverts sans window.opener', () => {
    const sortie = sanitizeDocumentHtml('<a href="https://exemple.com">lien</a><a href="#note1">1</a>');
    expect(sortie).toContain('href="https://exemple.com"');
    expect(sortie).toContain('href="#note1"');
    expect(sortie).toContain('rel="noopener noreferrer"');
  });

  it('garde les images intégrées en data URI mais refuse data: sur les liens', () => {
    const sortie = sanitizeDocumentHtml('<img src="data:image/png;base64,AAAA" alt="logo"><a href="data:text/html,<script>alert(1)</script>">x</a>');
    expect(sortie).toContain('src="data:image/png;base64,AAAA"');
    expect(sortie).not.toContain('data:text/html');
  });
});
