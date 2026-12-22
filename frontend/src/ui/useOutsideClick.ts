import { useRef, type MouseEvent } from 'react';

function isOutside(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const box = event.currentTarget.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x < box.left || x > box.right || y < box.top || y > box.bottom;
}

/** Closes a dialog when the area around it is clicked. Selecting text and letting go outside does not count. */
export function useOutsideClick(onClose: () => void) {
  const pressed = useRef(false);
  return {
    onMouseDown: (event: MouseEvent<HTMLDialogElement>) => {
      pressed.current = event.button === 0 && isOutside(event);
    },
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (pressed.current && isOutside(event)) onClose();
      pressed.current = false;
    },
  };
}
