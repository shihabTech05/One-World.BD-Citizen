import React, { useMemo, useState } from 'react';
import {
  Autocomplete,
  Box,
  Checkbox,
  CircularProgress,
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Radio,
  RadioGroup,
  TextField,
  Typography,
  type TextFieldProps,
} from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { DESIGN_TOKENS } from '../tokens/tokens';

const TOP_LABELED_INPUT_SX = {
  '& .MuiOutlinedInput-root': {
    borderRadius: `${DESIGN_TOKENS.radius.md}px`,
    minHeight: 48,
    backgroundColor: DESIGN_TOKENS.colors.surface,
    fontSize: '0.975rem',
    '& fieldset': {
      borderColor: DESIGN_TOKENS.colors.border,
      transition: 'border-color 150ms ease, box-shadow 150ms ease',
    },
    '&:hover fieldset': {
      borderColor: DESIGN_TOKENS.colors.borderStrong,
    },
    '&.Mui-focused fieldset': {
      borderColor: DESIGN_TOKENS.colors.focusRing,
      borderWidth: '2px',
    },
  },
  '& .MuiOutlinedInput-input': {
    py: 1.65,
    '&::placeholder': {
      color: '#64748B',
      opacity: 0.85,
    },
  },
} as const;

function TopFieldLabel({
  htmlFor,
  label,
  required,
}: {
  htmlFor: string;
  label: string;
  required?: boolean;
}) {
  return (
    <Typography
      component="label"
      htmlFor={htmlFor}
      sx={{
        display: 'block',
        mb: 0.9,
        fontSize: '0.9375rem',
        fontWeight: 500,
        color: DESIGN_TOKENS.colors.inkPrimary,
        lineHeight: 1.4,
      }}
    >
      {label}
      {required ? (
        <Box component="span" aria-hidden="true" sx={{ color: DESIGN_TOKENS.colors.statusError, ml: 0.35 }}>
          *
        </Box>
      ) : null}
    </Typography>
  );
}

export interface SelectOption<TValue extends string = string> {
  readonly value: TValue;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface CitizenTextFieldProps
  extends Omit<TextFieldProps, 'value' | 'onChange' | 'error' | 'helperText'> {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  errorText?: string;
  helperText?: string;
  uppercase?: boolean;
  labelPlacement?: 'floating' | 'top';
  startIcon?: React.ReactNode;
}

export function CitizenTextField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  uppercase = false,
  labelPlacement = 'floating',
  startIcon,
  fullWidth = true,
  required,
  slotProps,
  sx,
  ...rest
}: CitizenTextFieldProps) {
  const isTop = labelPlacement === 'top';
  const mergedStartAdornment = startIcon ? (
    <InputAdornment position="start" sx={{ color: '#94A3B8', mr: 0.75 }}>
      {startIcon}
    </InputAdornment>
  ) : undefined;

  const field = (
    <TextField
      id={id}
      label={isTop ? undefined : label}
      required={required}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(uppercase ? e.target.value.toUpperCase() : e.target.value)}
      slotProps={{
        ...slotProps,
        input: {
          ...(typeof slotProps?.input === 'object' && slotProps.input !== null ? slotProps.input : {}),
          ...(mergedStartAdornment ? { startAdornment: mergedStartAdornment } : {}),
        },
      }}
      sx={isTop ? [TOP_LABELED_INPUT_SX, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])] : sx}
      {...rest}
    />
  );

  if (!isTop) {
    return field;
  }

  return (
    <Box sx={{ width: fullWidth ? '100%' : 'auto' }}>
      <TopFieldLabel htmlFor={id} label={label} required={required} />
      {field}
    </Box>
  );
}

export interface CitizenPasswordFieldProps
  extends Omit<TextFieldProps, 'type' | 'value' | 'onChange' | 'error' | 'helperText'> {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  errorText?: string;
  helperText?: string;
  showPasswordLabel: string;
  hidePasswordLabel: string;
  labelPlacement?: 'floating' | 'top';
  startIcon?: React.ReactNode;
}

export function CitizenPasswordField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  showPasswordLabel,
  hidePasswordLabel,
  labelPlacement = 'floating',
  startIcon,
  fullWidth = true,
  required,
  slotProps,
  sx,
  ...rest
}: CitizenPasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const isTop = labelPlacement === 'top';
  const mergedStartAdornment = startIcon ? (
    <InputAdornment position="start" sx={{ color: '#94A3B8', mr: 0.75 }}>
      {startIcon}
    </InputAdornment>
  ) : undefined;

  const field = (
    <TextField
      id={id}
      label={isTop ? undefined : label}
      required={required}
      type={visible ? 'text' : 'password'}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(e.target.value)}
      slotProps={{
        ...slotProps,
        input: {
          ...(mergedStartAdornment ? { startAdornment: mergedStartAdornment } : {}),
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label={visible ? hidePasswordLabel : showPasswordLabel}
                onClick={() => setVisible((prev) => !prev)}
                edge="end"
                size="small"
                sx={{ color: '#64748B' }}
              >
                {visible ? (
                  <VisibilityOffOutlinedIcon fontSize="small" />
                ) : (
                  <VisibilityOutlinedIcon fontSize="small" />
                )}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
      sx={isTop ? [TOP_LABELED_INPUT_SX, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])] : sx}
      {...rest}
    />
  );

  if (!isTop) {
    return field;
  }

  return (
    <Box sx={{ width: fullWidth ? '100%' : 'auto' }}>
      <TopFieldLabel htmlFor={id} label={label} required={required} />
      {field}
    </Box>
  );
}

export interface CitizenSelectFieldProps<TValue extends string = string>
  extends Omit<TextFieldProps, 'select' | 'value' | 'onChange' | 'error' | 'helperText' | 'children'> {
  id: string;
  label: string;
  value: TValue;
  options: readonly SelectOption<TValue>[];
  onValueChange: (value: TValue) => void;
  errorText?: string;
  helperText?: string;
}

export function CitizenSelectField<TValue extends string = string>({
  id,
  label,
  value,
  options,
  onValueChange,
  errorText,
  helperText,
  fullWidth = true,
  ...rest
}: CitizenSelectFieldProps<TValue>) {
  return (
    <TextField
      select
      id={id}
      label={label}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(e.target.value as TValue)}
      {...rest}
    >
      {options.map((opt) => (
        <MenuItem key={opt.value} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

export interface CitizenAutocompleteFieldProps<TValue extends string = string> {
  id: string;
  label: string;
  value: TValue;
  options: readonly SelectOption<TValue>[];
  onValueChange: (value: TValue) => void;
  errorText?: string;
  helperText?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  loading?: boolean;
  loadingText?: string;
  noOptionsText?: string;
  unavailableText?: string;
  isUnavailable?: boolean;
  invalidSavedValueText?: string;
  fullWidth?: boolean;
}

export function CitizenAutocompleteField<TValue extends string = string>({
  id,
  label,
  value,
  options,
  onValueChange,
  errorText,
  helperText,
  placeholder,
  required = false,
  disabled = false,
  loading = false,
  loadingText,
  noOptionsText,
  unavailableText,
  isUnavailable = false,
  invalidSavedValueText,
  fullWidth = true,
}: CitizenAutocompleteFieldProps<TValue>) {
  const matchedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  // Preserve saved value visibly while loading or if server retired a saved code, without silently mutating it
  const hasInvalidSavedValue =
    Boolean(value) && !loading && !isUnavailable && options.length > 0 && !matchedOption;

  const syntheticPreservedOption = useMemo<SelectOption<TValue> | null>(() => {
    if (!value || matchedOption) return null;
    if (loading || isUnavailable || hasInvalidSavedValue) {
      return { value, label: value, disabled: true };
    }
    return null;
  }, [value, matchedOption, loading, isUnavailable, hasInvalidSavedValue]);

  const resolvedValue = matchedOption ?? syntheticPreservedOption;
  const effectiveError =
    errorText ||
    (isUnavailable ? unavailableText : undefined) ||
    (hasInvalidSavedValue ? invalidSavedValueText : undefined);

  const effectiveHelper =
    effectiveError ||
    (loading ? loadingText : undefined) ||
    helperText;

  return (
    <Autocomplete<SelectOption<TValue>, false, false, false>
      id={id}
      fullWidth={fullWidth}
      options={options as SelectOption<TValue>[]}
      value={resolvedValue}
      loading={loading}
      disabled={disabled || isUnavailable}
      loadingText={loadingText}
      noOptionsText={isUnavailable ? unavailableText : noOptionsText}
      getOptionLabel={(opt) => opt.label}
      getOptionDisabled={(opt) => Boolean(opt.disabled)}
      isOptionEqualToValue={(opt, val) => opt.value === val.value}
      onChange={(_event, next) => {
        onValueChange((next?.value ?? '') as TValue);
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          required={required}
          error={Boolean(effectiveError)}
          helperText={effectiveHelper}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: (
                <>
                  {loading ? <CircularProgress color="inherit" size={16} /> : null}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}

export interface CitizenDateFieldProps
  extends Omit<TextFieldProps, 'type' | 'value' | 'onChange' | 'error' | 'helperText'> {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  errorText?: string;
  helperText?: string;
  minDate?: string;
  maxDate?: string;
}

export function CitizenDateField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  minDate,
  maxDate,
  fullWidth = true,
  slotProps,
  ...rest
}: CitizenDateFieldProps) {
  return (
    <TextField
      id={id}
      type="date"
      label={label}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(e.target.value)}
      slotProps={{
        ...slotProps,
        inputLabel: { shrink: true },
        htmlInput: {
          ...(minDate ? { min: minDate } : {}),
          ...(maxDate ? { max: maxDate } : {}),
        },
      }}
      {...rest}
    />
  );
}

export interface CitizenPhoneFieldProps
  extends Omit<TextFieldProps, 'type' | 'value' | 'onChange' | 'error' | 'helperText'> {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  errorText?: string;
  helperText?: string;
  labelPlacement?: 'floating' | 'top';
  startIcon?: React.ReactNode;
}

export function CitizenPhoneField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  placeholder = '+8801712345678',
  labelPlacement = 'floating',
  startIcon,
  fullWidth = true,
  required,
  slotProps,
  sx,
  ...rest
}: CitizenPhoneFieldProps) {
  const isTop = labelPlacement === 'top';
  const mergedStartAdornment = startIcon ? (
    <InputAdornment position="start" sx={{ color: '#94A3B8', mr: 0.75 }}>
      {startIcon}
    </InputAdornment>
  ) : undefined;

  const field = (
    <TextField
      id={id}
      type="tel"
      label={isTop ? undefined : label}
      required={required}
      placeholder={placeholder}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(e.target.value)}
      slotProps={{
        ...slotProps,
        input: {
          ...(typeof slotProps?.input === 'object' && slotProps.input !== null ? slotProps.input : {}),
          ...(mergedStartAdornment ? { startAdornment: mergedStartAdornment } : {}),
        },
        htmlInput: {
          inputMode: 'tel',
        },
      }}
      sx={isTop ? [TOP_LABELED_INPUT_SX, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])] : sx}
      {...rest}
    />
  );

  if (!isTop) {
    return field;
  }

  return (
    <Box sx={{ width: fullWidth ? '100%' : 'auto' }}>
      <TopFieldLabel htmlFor={id} label={label} required={required} />
      {field}
    </Box>
  );
}

export interface CitizenNumericFieldProps
  extends Omit<TextFieldProps, 'value' | 'onChange' | 'error' | 'helperText'> {
  id: string;
  label: string;
  value: string | number;
  onValueChange: (value: string) => void;
  errorText?: string;
  helperText?: string;
  digitsOnly?: boolean;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  labelPlacement?: 'floating' | 'top';
  startIcon?: React.ReactNode;
}

export function CitizenNumericField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  digitsOnly = false,
  maxLength,
  min,
  max,
  step,
  labelPlacement = 'floating',
  startIcon,
  fullWidth = true,
  required,
  slotProps,
  sx,
  ...rest
}: CitizenNumericFieldProps) {
  const isTop = labelPlacement === 'top';
  const mergedStartAdornment = startIcon ? (
    <InputAdornment position="start" sx={{ color: '#94A3B8', mr: 0.75 }}>
      {startIcon}
    </InputAdornment>
  ) : undefined;

  const field = (
    <TextField
      id={id}
      type={digitsOnly ? 'text' : 'number'}
      label={isTop ? undefined : label}
      required={required}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => {
        if (digitsOnly) {
          const cleaned = e.target.value.replace(/\D/g, '');
          onValueChange(maxLength ? cleaned.slice(0, maxLength) : cleaned);
        } else {
          onValueChange(e.target.value);
        }
      }}
      slotProps={{
        ...slotProps,
        input: {
          ...(typeof slotProps?.input === 'object' && slotProps.input !== null ? slotProps.input : {}),
          ...(mergedStartAdornment ? { startAdornment: mergedStartAdornment } : {}),
        },
        htmlInput: {
          inputMode: 'numeric',
          ...(maxLength ? { maxLength } : {}),
          ...(min !== undefined ? { min } : {}),
          ...(max !== undefined ? { max } : {}),
          ...(step !== undefined ? { step } : {}),
        },
      }}
      sx={isTop ? [TOP_LABELED_INPUT_SX, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])] : sx}
      {...rest}
    />
  );

  if (!isTop) {
    return field;
  }

  return (
    <Box sx={{ width: fullWidth ? '100%' : 'auto' }}>
      <TopFieldLabel htmlFor={id} label={label} required={required} />
      {field}
    </Box>
  );
}

export interface CitizenRadioGroupProps<TValue extends string = string> {
  id: string;
  label: string;
  value: TValue;
  options: readonly SelectOption<TValue>[];
  onValueChange: (value: TValue) => void;
  row?: boolean;
  disabled?: boolean;
  errorText?: string;
}

export function CitizenRadioGroup<TValue extends string = string>({
  id,
  label,
  value,
  options,
  onValueChange,
  row = true,
  disabled = false,
  errorText,
}: CitizenRadioGroupProps<TValue>) {
  const labelId = `${id}-label`;
  return (
    <FormControl error={Boolean(errorText)} disabled={disabled}>
      <FormLabel id={labelId}>{label}</FormLabel>
      <RadioGroup
        row={row}
        aria-labelledby={labelId}
        value={value}
        onChange={(e) => onValueChange(e.target.value as TValue)}
      >
        {options.map((opt) => (
          <FormControlLabel
            key={opt.value}
            value={opt.value}
            control={<Radio />}
            label={opt.label}
            disabled={disabled || opt.disabled}
          />
        ))}
      </RadioGroup>
      {errorText && <FormHelperText>{errorText}</FormHelperText>}
    </FormControl>
  );
}

export interface CitizenCheckboxFieldProps {
  id: string;
  label: React.ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  errorText?: string;
}

export function CitizenCheckboxField({
  id,
  label,
  checked,
  onCheckedChange,
  disabled = false,
  errorText,
}: CitizenCheckboxFieldProps) {
  return (
    <FormControl error={Boolean(errorText)} disabled={disabled}>
      <FormControlLabel
        control={
          <Checkbox
            id={id}
            checked={checked}
            disabled={disabled}
            onChange={(e) => onCheckedChange(e.target.checked)}
          />
        }
        label={label}
      />
      {errorText && <FormHelperText>{errorText}</FormHelperText>}
    </FormControl>
  );
}

export interface IdentifierSuggestionOption {
  readonly value: string;
  readonly label?: string;
  readonly subtitle?: string;
  readonly removable?: boolean;
}

export interface CitizenIdentifierFieldProps {
  id: string;
  label: string;
  value: string;
  suggestions: readonly IdentifierSuggestionOption[];
  onValueChange: (value: string) => void;
  onSelectSuggestion?: (option: IdentifierSuggestionOption) => void;
  onRemoveSuggestion?: (value: string) => void;
  removeSuggestionLabel?: string;
  placeholder?: string;
  helperText?: string;
  errorText?: string;
  autoComplete?: string;
  required?: boolean;
  fullWidth?: boolean;
  labelPlacement?: 'floating' | 'top';
  startIcon?: React.ReactNode;
}

export function CitizenIdentifierField({
  id,
  label,
  value,
  suggestions,
  onValueChange,
  onSelectSuggestion,
  onRemoveSuggestion,
  removeSuggestionLabel = 'Remove suggestion',
  placeholder,
  helperText,
  errorText,
  autoComplete = 'username',
  required = false,
  fullWidth = true,
  labelPlacement = 'floating',
  startIcon,
}: CitizenIdentifierFieldProps) {
  const isTop = labelPlacement === 'top';
  const mergedStartAdornment = startIcon ? (
    <InputAdornment position="start" sx={{ color: '#8A99A1', mr: 0.75 }}>
      {startIcon}
    </InputAdornment>
  ) : undefined;

  const field = (
    <Autocomplete<IdentifierSuggestionOption, false, false, true>
      id={id}
      freeSolo
      openOnFocus={suggestions.length > 0}
      options={[...suggestions]}
      value={null}
      inputValue={value}
      onInputChange={(_event, nextInputValue, reason) => {
        if (reason === 'reset') return;
        onValueChange(nextInputValue);
      }}
      onChange={(_event, nextValue) => {
        if (!nextValue) return;
        if (typeof nextValue === 'string') {
          onValueChange(nextValue);
          return;
        }
        onValueChange(nextValue.value);
        onSelectSuggestion?.(nextValue);
      }}
      getOptionLabel={(opt) => (typeof opt === 'string' ? opt : opt.value)}
      filterOptions={(options, state) => {
        const query = state.inputValue.trim().toLowerCase();
        if (!query) return options;
        return options.filter(
          (opt) =>
            opt.value.toLowerCase().includes(query) ||
            (opt.label?.toLowerCase().includes(query) ?? false) ||
            (opt.subtitle?.toLowerCase().includes(query) ?? false)
        );
      }}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props as React.HTMLAttributes<HTMLLIElement> & { key: React.Key };
        return (
          <Box
            component="li"
            key={key}
            {...optionProps}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              py: 1,
              px: 1.5,
            }}
          >
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: DESIGN_TOKENS.colors.inkPrimary,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {option.value}
              </Typography>
              {(option.label || option.subtitle) && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', fontSize: '0.78rem', lineHeight: 1.3 }}
                >
                  {[option.label, option.subtitle].filter(Boolean).join(' · ')}
                </Typography>
              )}
            </Box>
            {option.removable && onRemoveSuggestion && (
              <IconButton
                type="button"
                size="small"
                aria-label={`${removeSuggestionLabel}: ${option.value}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveSuggestion(option.value);
                }}
                sx={{
                  width: 32,
                  height: 32,
                  minWidth: 32,
                  minHeight: 32,
                  color: DESIGN_TOKENS.colors.inkSecondary,
                  flexShrink: 0,
                  '&:hover': {
                    backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
                    color: DESIGN_TOKENS.colors.inkPrimary,
                  },
                }}
              >
                <CloseIcon sx={{ fontSize: 16 }} />
              </IconButton>
            )}
          </Box>
        );
      }}
      slotProps={{
        popper: {
          sx: {
            zIndex: 1450,
          },
        },
        listbox: {
          sx: {
            py: 0.5,
          },
        },
        paper: {
          elevation: 0,
          sx: {
            mt: 0.5,
            borderRadius: `${DESIGN_TOKENS.radius.md}px`,
            border: '1px solid',
            borderColor: DESIGN_TOKENS.colors.border,
            boxShadow: '0 12px 28px -12px rgba(30, 47, 56, 0.18)',
          },
        },
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={isTop ? undefined : label}
          placeholder={placeholder}
          required={required}
          fullWidth={fullWidth}
          error={Boolean(errorText)}
          helperText={errorText || helperText}
          type="text"
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              autoComplete,
            },
            input: {
              ...params.slotProps.input,
              ...(mergedStartAdornment ? { startAdornment: mergedStartAdornment } : {}),
            },
          }}
          sx={isTop ? TOP_LABELED_INPUT_SX : undefined}
        />
      )}
    />
  );

  if (!isTop) {
    return field;
  }

  return (
    <Box sx={{ width: fullWidth ? '100%' : 'auto' }}>
      <TopFieldLabel htmlFor={id} label={label} required={required} />
      {field}
    </Box>
  );
}
