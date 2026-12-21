import { fileExtension, isPdfFile, mimeFromExt } from './storage-primitives';

describe('storage primitives', () => {
  it('fileExtension', () => {
    expect(fileExtension('lease.pdf')).toBe('pdf');
    expect(fileExtension('archive.tar.gz')).toBe('gz');
    expect(fileExtension('noext')).toBe('bin');
    expect(fileExtension('noext', 'pdf')).toBe('pdf');
  });

  it('mimeFromExt', () => {
    expect(mimeFromExt('PDF')).toBe('application/pdf');
    expect(mimeFromExt('heic')).toBe('image/heic');
    expect(mimeFromExt('xyz')).toBe('application/octet-stream');
  });

  it('isPdfFile', () => {
    expect(isPdfFile(new File([], 'a.pdf'))).toBe(true);
    expect(isPdfFile(new File([], 'a.bin', { type: 'application/pdf' }))).toBe(true);
    expect(isPdfFile(new File([], 'a.png', { type: 'image/png' }))).toBe(false);
  });
});
