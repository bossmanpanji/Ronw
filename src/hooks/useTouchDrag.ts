import { useEffect, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react';

export interface ActiveTouchDrag<T> {
  payload: T;
  label: string;
  dropType: string;
  x: number;
  y: number;
  overDropId: string | null;
}

export function useTouchDrag<T>(
  onDrop: (payload: T, targetDropId: string) => void,
) {
  const [touchDrag, setTouchDrag] = useState<ActiveTouchDrag<T> | null>(null);
  const stateRef = useRef<ActiveTouchDrag<T> | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  useEffect(() => {
    if (!touchDrag) return;

    function handleTouchMove(event: globalThis.TouchEvent) {
      const current = stateRef.current;
      if (!current) return;
      const touch = event.touches[0];
      if (!touch) return;

      event.preventDefault();

      const element = document.elementFromPoint(touch.clientX, touch.clientY);
      const dropTarget = element?.closest(`[data-dnd-type="${current.dropType}"]`);
      const nextOverId = dropTarget?.getAttribute('data-dnd-id') ?? null;

      const updated: ActiveTouchDrag<T> = {
        ...current,
        x: touch.clientX,
        y: touch.clientY,
        overDropId: nextOverId,
      };
      stateRef.current = updated;
      setTouchDrag(updated);
    }

    function handleTouchEnd() {
      const current = stateRef.current;
      stateRef.current = null;
      setTouchDrag(null);
      if (current?.overDropId) {
        onDropRef.current(current.payload, current.overDropId);
      }
    }

    function handleTouchCancel() {
      stateRef.current = null;
      setTouchDrag(null);
    }

    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('touchcancel', handleTouchCancel);

    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [Boolean(touchDrag)]);

  function startTouchDrag(
    event: ReactTouchEvent,
    payload: T,
    label: string,
    dropType: string,
  ) {
    const touch = event.touches[0];
    if (!touch) return;
    const initial: ActiveTouchDrag<T> = {
      payload,
      label,
      dropType,
      x: touch.clientX,
      y: touch.clientY,
      overDropId: null,
    };
    stateRef.current = initial;
    setTouchDrag(initial);
  }

  return {
    touchDrag,
    startTouchDrag,
  };
}
