import { describe, expect, it } from 'vitest';
import { newest, progressPercent, resumeAt } from './progress';

const at = (positionSeconds: number, watched = false, updatedAt = 'b') => ({
  positionSeconds,
  watched,
  updatedAt
});

describe('resumeAt', () => {
  it('starts where the user stopped', () => {
    expect(resumeAt(at(125.7), 600)).toBe(125);
  });

  it('starts over when watched, barely started or at the end', () => {
    expect(resumeAt(undefined, 600)).toBe(0);
    expect(resumeAt(at(300, true), 600)).toBe(0);
    expect(resumeAt(at(3), 600)).toBe(0);
    expect(resumeAt(at(595), 600)).toBe(0);
  });
});

describe('progressPercent', () => {
  it('fills the bar for watched items', () => {
    expect(progressPercent(at(0, true), 600)).toBe(100);
  });

  it('shows the share watched, at least a sliver', () => {
    expect(progressPercent(at(150), 600)).toBe(25);
    expect(progressPercent(at(1), 6000)).toBe(2);
  });

  it('shows nothing without progress', () => {
    expect(progressPercent(undefined, 600)).toBeNull();
    expect(progressPercent(at(0), 600)).toBeNull();
    expect(progressPercent(at(30), 0)).toBeNull();
  });
});

describe('newest', () => {
  it('keeps the latest update', () => {
    expect(
      newest(at(10, false, 'a'), at(20, false, 'b'))?.positionSeconds
    ).toBe(20);
    expect(newest(undefined, at(20))?.positionSeconds).toBe(20);
  });
});
