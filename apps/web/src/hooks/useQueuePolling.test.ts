import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useQueuePolling } from './useQueuePolling';

describe('useQueuePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('polls every 4000ms when enabled and stops on unmount', async () => {
    const onPoll = vi.fn().mockResolvedValue(undefined);
    const { unmount } = renderHook(() => useQueuePolling(onPoll, true, 4000));

    expect(onPoll).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(4000);
    expect(onPoll).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(4000);
    expect(onPoll).toHaveBeenCalledTimes(2);

    unmount();
    await vi.advanceTimersByTimeAsync(8000);
    expect(onPoll).toHaveBeenCalledTimes(2);
  });

  it('does not poll when disabled', async () => {
    const onPoll = vi.fn();
    renderHook(() => useQueuePolling(onPoll, false, 4000));

    await vi.advanceTimersByTimeAsync(8000);
    expect(onPoll).not.toHaveBeenCalled();
  });

  it('pauses when document is hidden and resumes when visible', async () => {
    const onPoll = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });

    renderHook(() => useQueuePolling(onPoll, true, 4000));
    await vi.advanceTimersByTimeAsync(4000);
    expect(onPoll).not.toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(onPoll).toHaveBeenCalledTimes(1);
  });
});
