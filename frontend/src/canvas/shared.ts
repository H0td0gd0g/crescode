import type { AriaLabelConfig } from '@xyflow/react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export const FIT = { padding: '6%' as const, maxZoom: 1, duration: 150 };

export function pointOf(event: MouseEvent | TouchEvent) {
  const { clientX: x, clientY: y } = 'changedTouches' in event ? event.changedTouches[0] : event;
  return { x, y };
}

export function useAria() {
  const { t } = useTranslation();
  return useMemo<Partial<AriaLabelConfig>>(
    () => ({
      'node.a11yDescription.default': t('canvas.nodeHelp'),
      'node.a11yDescription.keyboardDisabled': t('canvas.nodeHelp'),
      'edge.a11yDescription.default': t('canvas.edgeHelp'),
      'minimap.ariaLabel': t('canvas.minimap'),
    }),
    [t],
  );
}
