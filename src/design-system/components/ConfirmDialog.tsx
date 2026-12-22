import React from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Drawer,
  Box,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { useLocalization } from '../../localization/i18n';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  confirmColor = 'primary',
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmColor?: 'primary' | 'error' | 'warning';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { dict } = useLocalization();
  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            mx: { xs: 0, sm: 3 },
            p: 0.5,
          },
        },
      }}
    >
      <DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ color: 'text.secondary', fontSize: '1rem', lineHeight: 1.6 }}>
          {description}
        </DialogContentText>
      </DialogContent>
      <DialogActions
        sx={{
          px: 3,
          pb: { xs: 'max(20px, env(safe-area-inset-bottom))', sm: 2.5 },
          pt: 1,
          gap: 1,
          flexDirection: { xs: 'column-reverse', sm: 'row' },
          '& > button': { width: { xs: '100%', sm: 'auto' }, ml: '0 !important' },
        }}
      >
        <Button variant="outlined" onClick={onClose} disabled={loading}>
          {cancelLabel ?? dict.common.cancel}
        </Button>
        <Button variant="contained" color={confirmColor} onClick={onConfirm} disabled={loading}>
          {confirmLabel ?? dict.common.confirm}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function MobileBottomSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { dict } = useLocalization();
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{ paper: {
        sx: {
          width: '100%',
          maxWidth: '100%',
          height: 'auto',
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          maxHeight: 'calc(100dvh - 16px)',
          p: 2.5,
          pb: 'max(20px, env(safe-area-inset-bottom))',
        },
      } }}
    >
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 2 }}>
        <Typography variant="h6">{title}</Typography>
        <IconButton onClick={onClose} aria-label={dict.common.close}>
          <CloseIcon />
        </IconButton>
      </Stack>
      <Box sx={{ overflowY: 'auto' }}>{children}</Box>
    </Drawer>
  );
}
