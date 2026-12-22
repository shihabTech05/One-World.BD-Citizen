import React from 'react';
import { Fade, Slide, useMediaQuery } from '@mui/material';
import type { TransitionProps } from '@mui/material/transitions';

/**
 * Slides dialogs up from the bottom edge on mobile viewports (<600px)
 * and keeps a standard fade transition on tablet/desktop viewports.
 */
export const ResponsiveDialogTransition = React.forwardRef<
  unknown,
  TransitionProps & { children: React.ReactElement }
>(function ResponsiveDialogTransition(props, ref) {
  const isMobile = useMediaQuery('(max-width:599.95px)', { noSsr: true });
  if (isMobile) {
    return <Slide direction="up" ref={ref} {...props} />;
  }
  return <Fade ref={ref} {...props} />;
});
