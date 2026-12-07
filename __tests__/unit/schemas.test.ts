import { queryBoolean } from '@/lib/schemas/common';
import { listSubmissionsQuery } from '@/lib/schemas/forms';
import { readHomepageSettings } from '@/lib/schemas/settings';

/**
 * Query strings arrive as text, so "false" is a non-empty string. These pin the
 * behaviour that `z.coerce.boolean()` got wrong.
 */

describe('queryBoolean', () => {
  it.each([
    ['true', true],
    ['1', true],
    [true, true],
    ['false', false],
    ['0', false],
    [false, false],
  ])('reads %p as %p', (input, expected) => {
    expect(queryBoolean.parse(input)).toBe(expected);
  });

  it('rejects anything else rather than guessing', () => {
    expect(queryBoolean.safeParse('yes').success).toBe(false);
    expect(queryBoolean.safeParse('').success).toBe(false);
  });

  it('lets the admin inbox ask for submissions that are not spam', () => {
    const query = listSubmissionsQuery.parse({ flaggedAsSpam: 'false' });
    expect(query.flaggedAsSpam).toBe(false);
  });

  it('leaves an absent filter unset', () => {
    expect(listSubmissionsQuery.parse({}).flaggedAsSpam).toBeUndefined();
  });
});

describe('readHomepageSettings', () => {
  it('keeps the stored figures when a document predates the future-projects figure', () => {
    const settings = readHomepageSettings({
      stats: {
        completed: { value: 11, plus: false },
        ongoing: { value: 3, plus: false },
        units: null,
        locations: { value: 6, plus: false },
      },
    });

    expect(settings.stats).toEqual({
      completed: { value: 11, plus: false },
      ongoing: { value: 3, plus: false },
      future: null,
      units: null,
      locations: { value: 6, plus: false },
    });
  });
});
