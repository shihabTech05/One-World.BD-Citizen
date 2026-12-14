import React, { useMemo, useState } from 'react';
import {
  Autocomplete,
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
  type TextFieldProps,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';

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
}

export function CitizenTextField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  uppercase = false,
  fullWidth = true,
  ...rest
}: CitizenTextFieldProps) {
  return (
    <TextField
      id={id}
      label={label}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(uppercase ? e.target.value.toUpperCase() : e.target.value)}
      {...rest}
    />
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
  fullWidth = true,
  slotProps,
  ...rest
}: CitizenPasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      id={id}
      label={label}
      type={visible ? 'text' : 'password'}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(e.target.value)}
      slotProps={{
        ...slotProps,
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label={visible ? hidePasswordLabel : showPasswordLabel}
                onClick={() => setVisible((prev) => !prev)}
                edge="end"
                size="small"
              >
                {visible ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
      {...rest}
    />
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
}

export function CitizenPhoneField({
  id,
  label,
  value,
  onValueChange,
  errorText,
  helperText,
  placeholder = '+8801712345678',
  fullWidth = true,
  slotProps,
  ...rest
}: CitizenPhoneFieldProps) {
  return (
    <TextField
      id={id}
      type="tel"
      label={label}
      placeholder={placeholder}
      value={value}
      fullWidth={fullWidth}
      error={Boolean(errorText)}
      helperText={errorText || helperText}
      onChange={(e) => onValueChange(e.target.value)}
      slotProps={{
        ...slotProps,
        htmlInput: {
          inputMode: 'tel',
        },
      }}
      {...rest}
    />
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
  fullWidth = true,
  slotProps,
  ...rest
}: CitizenNumericFieldProps) {
  return (
    <TextField
      id={id}
      type={digitsOnly ? 'text' : 'number'}
      label={label}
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
        htmlInput: {
          inputMode: 'numeric',
          ...(maxLength ? { maxLength } : {}),
          ...(min !== undefined ? { min } : {}),
          ...(max !== undefined ? { max } : {}),
          ...(step !== undefined ? { step } : {}),
        },
      }}
      {...rest}
    />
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
