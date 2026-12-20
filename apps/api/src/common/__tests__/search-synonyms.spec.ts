import { expandSearchTerms } from '../search-synonyms';

describe('expandSearchTerms', () => {
  it('expands namak to include salt and salt to include namak', () => {
    expect(expandSearchTerms('namak')).toEqual(
      expect.arrayContaining(['namak', 'salt']),
    );
    expect(expandSearchTerms('salt')).toEqual(
      expect.arrayContaining(['salt', 'namak']),
    );
  });

  it('expands common Hinglish grocery terms', () => {
    expect(expandSearchTerms('doodh')).toEqual(
      expect.arrayContaining(['doodh', 'milk']),
    );
    expect(expandSearchTerms('aam')).toEqual(
      expect.arrayContaining(['aam', 'mango']),
    );
    expect(expandSearchTerms('dhaniya')).toEqual(
      expect.arrayContaining(['dhaniya', 'coriander']),
    );
  });

  it('expands multi-word queries containing a synonym token', () => {
    expect(expandSearchTerms('sea salt')).toEqual(
      expect.arrayContaining(['sea salt', 'salt', 'namak']),
    );
  });

  it('returns empty array for blank input', () => {
    expect(expandSearchTerms('')).toEqual([]);
    expect(expandSearchTerms('   ')).toEqual([]);
    expect(expandSearchTerms(undefined)).toEqual([]);
  });
});
