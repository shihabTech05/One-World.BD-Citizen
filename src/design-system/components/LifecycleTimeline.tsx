import React from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { CheckCircle as CheckCircleIcon } from '@mui/icons-material';
import { RadioButtonChecked as RadioButtonCheckedIcon } from '@mui/icons-material';
import type { ApplicationTimelineEvent } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { formatDateTime } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { StatusChip } from './StatusChip';

export function LifecycleTimeline({
  events,
}: {
  events: readonly ApplicationTimelineEvent[];
}) {
  const { language, dict } = useLocalization();
  const ordered = [...events].reverse();
  const showEnglishSourceNotice = ordered.some((evt) =>
    isSerbianMissingBackendTranslation(language, evt.titleSr)
  );

  return (
    <Stack spacing={0}>
      {showEnglishSourceNotice && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {dict.common.backendContentEnglishNotice}
        </Alert>
      )}
      {ordered.map((evt, idx) => {
        const isLatest = idx === 0;
        const isLast = idx === ordered.length - 1;
        return (
          <Box key={evt.eventId} sx={{ display: 'flex', gap: 2 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 0.4 }}>
              {isLatest ? (
                <RadioButtonCheckedIcon sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} />
              ) : (
                <CheckCircleIcon sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.timelineMuted }} />
              )}
              {!isLast && (
                <Box sx={{ width: 2, flexGrow: 1, backgroundColor: DESIGN_TOKENS.colors.border, my: 0.75 }} />
              )}
            </Box>
            <Box sx={{ pb: isLast ? 0 : 3, flexGrow: 1, minWidth: 0 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={0.75}
               sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: "space-between" }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {selectLocalizedText(language, {
                    en: evt.titleEn,
                    bn: evt.titleBn,
                    sr: evt.titleSr,
                  })}
                </Typography>
                <Typography variant="caption" color="text.secondary" className="tabular-nums">
                  {formatDateTime(evt.timestamp, language, true)}
                </Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                {dict.tracking.officeLabels[evt.office]}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                {selectLocalizedText(language, {
                  en: evt.descriptionEn,
                  bn: evt.descriptionBn,
                  sr: evt.descriptionSr,
                })}
              </Typography>
              <Box sx={{ mt: 1 }}>
                <StatusChip status={evt.statusAfter} />
              </Box>
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}
