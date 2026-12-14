import React, { useState } from 'react';
import {
  Checkbox,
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
